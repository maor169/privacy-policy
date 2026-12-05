async function handler(request, env) {
  // Opens a support ticket. Works in two modes:
  //  1. Workflow function node: reads vars.app, vars.bug_description,
  //     vars.bug_device and returns vars.ticket_id and friends.
  //  2. Agent function tool: reads input.{type, summary, details} sent by
  //     the AI agent and returns { ticket_id }.
  // Tickets are stored in env.KV (if bound) and optionally forwarded to the
  // TICKET_WEBHOOK_URL secret (Make, Zapier, Google Sheets, Slack...).
  // Secrets (set in the function settings in Kapso, never in this file):
  //   TICKET_WEBHOOK_URL     https URL that receives each ticket as JSON
  //   TICKET_WEBHOOK_SECRET  sent as X-Ticket-Secret so the receiver can verify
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

  const DAILY_LIMIT_PER_PHONE = 5;
  const TICKET_TTL_SECONDS = 60 * 60 * 24 * 180; // keep tickets for 180 days

  // Short, readable ticket number: date + random suffix, e.g. 1205-4821.
  const now = new Date();
  const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(now.getUTCDate()).padStart(2, '0');
  const randomBytes = new Uint32Array(1);
  crypto.getRandomValues(randomBytes);
  const rand = String(randomBytes[0] % 10000).padStart(4, '0');
  let ticketId = mm + dd + '-' + rand;

  const phone = clip(context.phone_number || '', 30);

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
    customer_phone: phone,
    customer_name: clip((context.contact && context.contact.profile_name) || '', 80)
  };

  // Spam protection: at most DAILY_LIMIT_PER_PHONE tickets per number per
  // day. Over the limit, the customer gets their latest ticket number back
  // and nothing new is stored or forwarded.
  let rateLimited = false;
  const rateKey = 'rate:' + (phone || 'unknown') + ':' + now.toISOString().slice(0, 10);
  if (env && env.KV) {
    try {
      const rate = JSON.parse((await env.KV.get(rateKey)) || '{"count":0,"last":""}');
      if (rate.count >= DAILY_LIMIT_PER_PHONE && rate.last) {
        rateLimited = true;
        ticketId = rate.last;
      } else {
        await env.KV.put(rateKey, JSON.stringify({ count: rate.count + 1, last: ticketId }), { expirationTtl: 60 * 60 * 48 });
        await env.KV.put('ticket:' + ticketId, JSON.stringify(ticket), { expirationTtl: TICKET_TTL_SECONDS });
      }
    } catch (error) {
      ticket.storage_error = clip(String(error), 200);
    }
  }

  // Optional forwarding to Make / Zapier / Sheets / Slack. HTTPS only, no
  // redirects, 5 second timeout. If TICKET_WEBHOOK_SECRET is set it is sent
  // in the X-Ticket-Secret header so the receiver can reject forged calls.
  let forwarded = false;
  const hookUrl = env && env.TICKET_WEBHOOK_URL ? String(env.TICKET_WEBHOOK_URL) : '';
  if (hookUrl && hookUrl.indexOf('https://') === 0 && !rateLimited) {
    const controller = new AbortController();
    const timer = setTimeout(function () { controller.abort(); }, 5000);
    try {
      const headers = { 'Content-Type': 'application/json' };
      if (env.TICKET_WEBHOOK_SECRET) headers['X-Ticket-Secret'] = String(env.TICKET_WEBHOOK_SECRET);
      const res = await fetch(hookUrl, {
        method: 'POST',
        headers: headers,
        body: JSON.stringify(ticket),
        redirect: 'manual',
        signal: controller.signal
      });
      forwarded = res.status >= 200 && res.status < 300;
    } catch (error) {
      forwarded = false;
    } finally {
      clearTimeout(timer);
    }
  }

  const body = input
    ? {
        ticket_id: ticketId,
        forwarded: forwarded,
        rate_limited: rateLimited,
        note: rateLimited ? 'Daily ticket limit reached for this number; this is their latest ticket. Do not open more.' : undefined
      }
    : {
        vars: {
          ticket_id: ticketId,
          ticket_summary: clipBytes(ticket.summary, 1000),
          ticket_device: clipBytes(ticket.device, 300),
          ticket_forwarded: forwarded,
          ticket_rate_limited: rateLimited
        }
      };

  return new Response(JSON.stringify(body), {
    headers: { 'Content-Type': 'application/json' }
  });
}
