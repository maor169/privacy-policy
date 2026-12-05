async function handler(request, env) {
  // Function node: turns the customer's app choice (button press or typed
  // text) into vars.app and vars.app_name for the rest of the workflow.
  const payload = await request.json();
  const vars = (payload && payload.execution_context && payload.execution_context.vars) || {};

  const APPS = {
    smart_shopping: 'קנייה חכמה',
    triptogether: 'TripTogether',
    woodfit: 'WoodFit Puzzle'
  };

  function extractChoice(value) {
    if (value === null || value === undefined) return '';
    if (typeof value === 'string' || typeof value === 'number') return String(value).trim();
    if (typeof value === 'object') {
      const nested =
        (value.interactive && (value.interactive.button_reply || value.interactive.list_reply)) ||
        value.button_reply ||
        value.list_reply;
      if (nested && typeof nested === 'object') {
        return String(nested.id || nested.title || '').trim();
      }
      const direct = value.button_id || value.list_id || value.id || value.text || value.body || value.value;
      if (direct && typeof direct === 'object' && direct.body) return String(direct.body).trim();
      if (direct !== undefined && direct !== null) return String(direct).trim();
    }
    return '';
  }

  const raw = extractChoice(vars.app_choice);
  const text = raw.toLowerCase();

  let app = 'unknown';
  if (APPS[text]) {
    app = text;
  } else if (/קני|קנייה|קניה|רשימ|סופר|shopping|smart/.test(text)) {
    app = 'smart_shopping';
  } else if (/trip|טיול|טריפ|together/.test(text)) {
    app = 'triptogether';
  } else if (/wood|פאזל|puzzle|משחק/.test(text)) {
    app = 'woodfit';
  }

  const result = {
    vars: {
      app: app,
      app_name: APPS[app] || 'כללי',
      // Keep what the customer typed when it was not a menu button, so the
      // AI agent can use it later as context.
      app_choice_text: APPS[text] ? '' : raw.slice(0, 500)
    }
  };

  return new Response(JSON.stringify(result), {
    headers: { 'Content-Type': 'application/json' }
  });
}
