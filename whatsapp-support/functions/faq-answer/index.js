async function handler(request, env) {
  // Function node: returns a ready answer for common questions, per app.
  // Answers are based on the published privacy policies and account
  // deletion pages. Update them here when an app changes.
  const payload = await request.json();
  const vars = (payload && payload.execution_context && payload.execution_context.vars) || {};

  const app = vars.app || 'unknown';
  const topic = vars.faq_topic || '';
  const EMAIL = 'maor169@gmail.com';
  const SITE = 'https://maor169.github.io/privacy-policy';

  const ANSWERS = {
    delete_account: {
      smart_shopping:
        'מחיקת חשבון ב*קנייה חכמה*:\n' +
        '• אפשר למחוק את החשבון וכל הנתונים ישירות מתוך האפליקציה.\n' +
        '• או לשלוח מייל ל-' + EMAIL + ' עם הנושא: "בקשה למחיקת חשבון — קנייה חכמה".\n\n' +
        'נמחקים: כל רשימות הקניות, כל הפריטים ופרטי חשבון Google המשויכים.\n' +
        'בקשה במייל מטופלת תוך 7 ימי עסקים.',
      triptogether:
        'מחיקת חשבון ב*TripTogether*:\n' +
        '• באפליקציה: Profile ← גוללים ל-Delete Account ← Delete Permanently.\n' +
        '• בלי להתקין מחדש: מייל ל-' + EMAIL + ' עם הנושא "TripTogether account deletion request" וכתובת המייל של החשבון.\n\n' +
        'נמחקים: הפרופיל, הטיולים שבבעלותך עם ההודעות והמדיה שלהם, והתוכן שכתבת בטיולים משותפים. תוכן שחברים אחרים יצרו נשאר אצלם.',
      woodfit:
        'ל-*WoodFit Puzzle* אין חשבונות משתמש, והמשחק לא אוסף ולא שולח מידע אישי.\n' +
        'ההתקדמות וההגדרות נשמרות רק במחשב שלך. כדי למחוק אותן, פשוט מסירים את המשחק מ-Windows.',
      unknown:
        'מחיקת חשבון:\n' +
        '• קנייה חכמה: מתוך האפליקציה, או מייל ל-' + EMAIL + ' עם הנושא "בקשה למחיקת חשבון — קנייה חכמה".\n' +
        '• TripTogether: Profile ← Delete Account, או מייל ל-' + EMAIL + '.\n' +
        '• WoodFit Puzzle: אין חשבון. מספיק להסיר את המשחק.'
    },
    privacy: {
      smart_shopping:
        'פרטיות ב*קנייה חכמה*:\n' +
        '• נשמרים רק פרטי חשבון Google (אם התחברת) ותוכן הרשימות, ב-Firebase, לצורך סנכרון.\n' +
        '• במצב אורח לא נאסף מידע מזהה.\n' +
        '• המידע לא נמכר ולא משותף עם גורמים אחרים.\n' +
        'המדיניות המלאה: ' + SITE + '/',
      triptogether:
        'פרטיות ב*TripTogether*:\n' +
        '• המידע משמש רק להפעלת החשבון, הטיולים, הצ\'אט, המפות וההתראות.\n' +
        '• אין פרסומות ולא מוכרים מידע.\n' +
        '• מיקום והתראות הם אופציונליים וניתנים לביטול בהגדרות אנדרואיד.\n' +
        'המדיניות המלאה: ' + SITE + '/triptogether.html',
      woodfit:
        'פרטיות ב*WoodFit Puzzle*:\n' +
        'המשחק עובד אופליין לגמרי, בלי חשבון ובלי פרסומות, ולא אוסף שום מידע אישי.\n' +
        'המדיניות המלאה: ' + SITE + '/woodfit-puzzle.html',
      unknown:
        'כל מדיניות הפרטיות של האפליקציות שלנו נמצאות כאן: ' + SITE + '/\n' +
        'בקצרה: אנחנו לא מוכרים מידע ולא משתמשים בו לפרסום.'
    },
    login_sync: {
      smart_shopping:
        'התחברות וסנכרון ב*קנייה חכמה*:\n' +
        '• כדי שהרשימות יסתנכרנו בין מכשירים ועם בני המשפחה, צריך להתחבר עם Google.\n' +
        '• במצב אורח הרשימות נשמרות עם מזהה זמני ולא מסתנכרנות.\n' +
        '• אם רשימה לא מתעדכנת: בדוק חיבור לאינטרנט, ושכולם מחוברים לאותה רשימה משותפת.',
      triptogether:
        'התחברות וסנכרון ב*TripTogether*:\n' +
        '• אפשר להתחבר עם Google או להמשיך כאורח.\n' +
        '• מצטרפים לטיול של חברים עם קוד ההזמנה של הטיול.\n' +
        '• לא מגיעות התראות? בדוק שההתראות מופעלות לאפליקציה בהגדרות אנדרואיד.',
      woodfit:
        '*WoodFit Puzzle* לא דורש התחברות ולא אינטרנט. ההתקדמות נשמרת מקומית במחשב.',
      unknown:
        'בקנייה חכמה וב-TripTogether מתחברים עם Google (או כאורח). WoodFit Puzzle לא דורש התחברות.'
    }
  };

  const byTopic = ANSWERS[topic] || null;
  const answer = byTopic ? (byTopic[app] || byTopic.unknown) : null;

  const faqText =
    (answer || 'לא מצאתי תשובה מוכנה לנושא הזה.') +
    '\n\nיש עוד שאלה? כתוב לי כאן ואשמח לעזור 🙂';

  return new Response(JSON.stringify({ vars: { faq_text: faqText } }), {
    headers: { 'Content-Type': 'application/json' }
  });
}
