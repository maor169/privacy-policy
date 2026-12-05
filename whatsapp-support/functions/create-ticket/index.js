async function handler(request, env) {
  // Opens a support ticket. Works in two modes:
  //  1. Workflow function node: reads vars.app, vars.bug_description,
  //     vars.bug_device and returns vars.ticket_id and friends.
  //  2. Agent function tool: reads input.{type, summary, details} sent by
  //     the AI agent and returns { ticket_id }.
  // Tickets are stored in env.KV (if bound) and optionally forwarded to the
  // TICKET_WEBHOOK_URL secret (Make, Zapier, Google Sheets, Slack...).
  const payload = await request.json();
  const ctx = (payload && payload.execution_context) || {};
  const vars = ctx.vars || {};
  const context = ctx.context || {};
  const input = payload && payload.input && typeof payload.input === 'object' ? payload.input : null;

  function clip(value, max) {
    if (value === null || value === undefined) return '';
    const text = typeof value === 'string' ? value : JSON.stringify(value);
    return text.length > max ? text.slice(0, max - 1) + '…' : text;
  }

  // emit_event string values are limited to 1024 bytes (Hebrew is 2 bytes
  // per letter), so clip by UTF-8 bytes, not characters.
  function clipBytes(value, maxBytes) {
    const text = clip(value, maxBytes);
    const encoder = new TextEncoder();
    if (encoder.encode(text).length <= maxBytes) return text;
    let out = '';
    let used = 0;
    for (const ch of text) {
      const size = encoder.encode(ch).length;
      if (used + size > maxBytes - 3) break;
      out += ch;
      used += size;
    }
    return out + '…';
  }

  function textOf(value) {
    if (value && typeof value === 'object') {
      if (value.text && typeof value.text === 'object' && value.text.body) return value.text.body;
      return value.text || value.body || value.value || JSON.stringify(value);
    }
    return value;
  }

  // Short, readable ticket number: date + random suffix, e.g. 1205-4821.
  const now = new Date();
  const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(now.getUTCDate()).padStart(2, '0');
  const rand = String(Math.floor(Math.random() * 10000)).padStart(4, '0');
  const ticketId = mm + dd + '-' + rand;

  const ticket = {
    ticket_id: ticketId,
    created_at: now.toISOString(),
    source: input ? 'ai_agent' : 'bug_form',
    type: clip((input && input.type) || 'bug', 40),
    app: clip(vars.app || (input && input.app) || 'unknown', 40),
    app_name: clip(vars.app_name || '', 60),
    summary: clip((input && input.summary) || textOf(vars.bug_description), 900),
    details: clip((input && input.details) || '', 2000),
    device: clip(textOf(vars.bug_device) || (input && input.device) || '', 300),
    customer_phone: clip(context.phone_number || '', 30),
    customer_name: clip((context.contact && context.contact.profile_name) || '', 80)
  };

  if (env && env.KV) {
    try {
      // Keep tickets for 180 days.
      await env.KV.put('ticket:' + ticketId, JSON.stringify(ticket), { expirationTtl: 60 * 60 * 24 * 180 });
    } catch (error) {
      ticket.storage_error = clip(String(error), 200);
    }
  }

  let forwarded = false;
  if (env && env.TICKET_WEBHOOK_URL) {
    try {
      const res = await fetch(env.TICKET_WEBHOOK_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(ticket)
      });
      forwarded = res.ok;
    } catch (error) {
      forwarded = false;
    }
  }

  const body = input
    ? { ticket_id: ticketId, forwarded: forwarded }
    : {
        vars: {
          ticket_id: ticketId,
          ticket_summary: clipBytes(ticket.summary, 1000),
          ticket_device: clipBytes(ticket.device, 300),
          ticket_forwarded: forwarded
        }
      };

  return new Response(JSON.stringify(body), {
    headers: { 'Content-Type': 'application/json' }
  });
}
