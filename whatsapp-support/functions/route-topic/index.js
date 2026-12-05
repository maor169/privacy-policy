async function handler(request, env) {
  // Decide node: routes the customer's topic choice to one of the workflow
  // branches. Menu presses map directly; typed text is matched by keywords,
  // and anything else goes straight to the AI agent with the text as the
  // question.
  const payload = await request.json();
  const vars = (payload && payload.execution_context && payload.execution_context.vars) || {};
  const availableEdges = Array.isArray(payload && payload.available_edges) ? payload.available_edges : [];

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

  const raw = extractChoice(vars.topic_choice);
  const text = raw.toLowerCase();

  // Menu row id -> [edge, faq topic]
  const MENU = {
    faq_delete: ['faq', 'delete_account'],
    faq_privacy: ['faq', 'privacy'],
    faq_login: ['faq', 'login_sync'],
    ask: ['ask', ''],
    bug: ['bug', ''],
    human: ['human', '']
  };

  let edge;
  let faqTopic = '';
  let userQuestion = '';

  if (MENU[text]) {
    edge = MENU[text][0];
    faqTopic = MENU[text][1];
  } else if (/נציג|אדם|בן אדם|אנושי|human|agent|representative/.test(text)) {
    edge = 'human';
  } else if (/באג|תקל|קריס|קורס|נתקע|לא עובד|שגיא|bug|crash|error|broken/.test(text)) {
    edge = 'bug';
  } else if (/מחק|מחיק|מוחק|מחוק|delete|remove my account/.test(text)) {
    edge = 'faq';
    faqTopic = 'delete_account';
  } else {
    // Free text: hand it to the AI agent as the customer's question.
    edge = 'ask_direct';
    userQuestion = raw.slice(0, 1500);
  }

  if (availableEdges.length > 0 && availableEdges.indexOf(edge) === -1) {
    edge = availableEdges.indexOf('ask_direct') !== -1 ? 'ask_direct' : availableEdges[0];
    userQuestion = userQuestion || raw.slice(0, 1500);
  }

  const result = { next_edge: edge, vars: { faq_topic: faqTopic } };
  if (userQuestion) result.vars.user_question = userQuestion;

  return new Response(JSON.stringify(result), {
    headers: { 'Content-Type': 'application/json' }
  });
}
