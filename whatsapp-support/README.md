# שירות לקוחות בוואטסאפ — KeyQuest Studio

בוט שירות בוואטסאפ לשלוש האפליקציות: **קנייה חכמה**, **TripTogether** ו-**WoodFit Puzzle**.
הבוט בנוי על [Kapso](https://kapso.ai), שמחבר את WhatsApp Business (Cloud API של Meta) לתהליכים אוטומטיים.

## מה הלקוח מקבל

```
הודעה נכנסת
  └─ ברכה + בחירת אפליקציה (3 כפתורים)
       └─ תפריט נושאים
            ├─ שאלות נפוצות (התחברות וסנכרון / מחיקת חשבון / פרטיות)
            │     → תשובה מוכנה לפי האפליקציה → שאלת המשך → עוזר AI
            ├─ שאלה אחרת → עוזר AI
            ├─ (הלקוח פשוט כתב טקסט) → עוזר AI עם השאלה שכתב
            ├─ דיווח על תקלה → תיאור → מכשיר → פנייה עם מספר → אישור ללקוח
            └─ שיחה עם נציג → הודעה ללקוח → העברה ל-Inbox של Kapso
```

- **עוזר AI** עונה בעברית או באנגלית, רק מתוך מאגר הידע (`workflows/customer-support/knowledge.js`).
  הוא יכול לפתוח פנייה בעצמו (`open_support_ticket`) או להעביר לנציג אנושי.
- **פניות** מקבלות מספר (למשל `1205-4821`), נשמרות כ-Project Event בשם `support.ticket_created`,
  ואפשר גם להעביר אותן אוטומטית ל-Google Sheets, Slack או מייל דרך Webhook (ראו שלב 5).
- **העברה לנציג** מסמנת את השיחה ב-Inbox של Kapso, ומשם עונים ללקוח ישירות.

## מבנה התיקייה

| קובץ | תפקיד |
|---|---|
| `workflows/customer-support/workflow.js` | התהליך עצמו (הקוד הוא המקור) |
| `workflows/customer-support/knowledge.js` | מאגר הידע של עוזר ה-AI |
| `workflows/customer-support/definition.json`, `workflow.yaml` | נוצרים אוטומטית מ-`npm run build` |
| `functions/resolve-app` | מזהה איזו אפליקציה נבחרה (גם מטקסט חופשי) |
| `functions/route-topic` | מנתב לפי הנושא (גם מטקסט חופשי) |
| `functions/faq-answer` | תשובות מוכנות לשאלות נפוצות, לכל אפליקציה |
| `functions/create-ticket` | פותח פנייה: מספר, שמירה ב-KV, הגבלת ספאם והעברה ל-Webhook |
| `tests/functions.test.js` | בדיקות לכל הפונקציות (`npm test`) |

## הפעלה — צעד אחר צעד

### 1. פתיחת חשבון וחיבור מספר
1. נרשמים בחינם ב-[app.kapso.ai](https://app.kapso.ai) ויוצרים פרויקט.
2. מחברים מספר WhatsApp Business. אפשר להתחיל עם מספר הבדיקה (sandbox) של Kapso.
   כדאי להשתמש במספר נפרד, שלא פעיל באפליקציית WhatsApp רגילה.

### 2. התקנה וחיבור הפרויקט
```bash
git clone https://github.com/maor169/keyquest-whatsapp-support.git
cd keyquest-whatsapp-support
npm install
npx kapso login
npx kapso link --project <project-id>
npx kapso status                               # בודקים שהחיבור עובד
npx kapso whatsapp numbers list --output json  # מעתיקים את phone_number_id
```

### 3. בחירת מודל AI ומספר
```bash
export KAPSO_PHONE_NUMBER_ID=<phone_number_id>
export KAPSO_AGENT_MODEL=<model name>   # רשימת המודלים: node ~/.claude/skills/automate-whatsapp/scripts/list-provider-models.js
npm run build
```
בלי `KAPSO_AGENT_MODEL` הסוכן ייווצר בלי מודל, ותצטרך לבחור אותו בעורך של Kapso.

### 4. הגדרת אירוע הפנייה (פעם אחת)
```bash
node ~/.claude/skills/automate-whatsapp/scripts/project-event-definitions.js create \
  --name support.ticket_created \
  --description "Support ticket opened from WhatsApp" \
  --property-schema '{"ticket_id":{"type":"string"},"type":{"type":"string"},"app":{"type":"string"},"summary":{"type":"string"},"device":{"type":"string"},"phone":{"type":"string"}}'
```

### 5. (רשות) קבלת הפניות בגיליון, ב-Slack או במייל
יוצרים Webhook ב-Make, ב-Zapier או ב-Google Apps Script, ושומרים את הכתובת שלו (חייבת להתחיל ב-`https://`)
כ-secret בשם `TICKET_WEBHOOK_URL` בהגדרות הפונקציה `create-ticket` ב-Kapso. מומלץ להוסיף גם secret
בשם `TICKET_WEBHOOK_SECRET` (מחרוזת אקראית ארוכה), ולבדוק בצד המקבל שהכותרת `X-Ticket-Secret` תואמת.
כל פנייה תישלח אליו כ-JSON עם מספר פנייה, אפליקציה, תיאור, מכשיר, טלפון ושם הלקוח.
כדי לשמור פניות גם ב-KV של Kapso, מחברים KV לפונקציה.

### 6. העלאה ובדיקה
```bash
npm test
npm run push:dry    # מה ייעלה
npm run push        # העלאה ל-Kapso
```
התהליך עולה במצב **draft**. בודקים אותו מהטלפון מול המספר, ורק אחר כך מפעילים
(`status: "active"` ב-`workflow.js`, או דרך העורך).

## עדכונים שוטפים
- **מידע חדש על אפליקציה**: עורכים את `knowledge.js`, ואם צריך גם את `functions/faq-answer/index.js`.
  אחר כך מריצים `npm test && npm run push`.
- **תקלות בייצור**: הסקיל `observe-whatsapp` מחפש בלוגים, בהודעות שלא נמסרו וב-webhooks שנכשלו.

## אבטחה
- **אין סודות בקוד.** מפתח ה-API של Kapso נשמר רק אצלך (`kapso login` שומר אותו ב-`~/.kapso`),
  וכתובת ה-Webhook והסוד שלה נשמרים כ-secrets בהגדרות הפונקציה ב-Kapso. `.gitignore` חוסם קבצי `.env` ומפתחות.
- **הפונקציות פרטיות** (`public_endpoint: false`), ורק Kapso יכול להפעיל אותן.
- **עוזר ה-AI מוגבל:** מה שהלקוח כותב לא נכנס להנחיות של הסוכן. הסוכן מתייחס לכל הודעה כמידע ולא כפקודה,
  אין לו גישה לחשבונות או לתשלומים, והוא לא מבקש סיסמאות, קודים או פרטי אשראי.
- **הגנה מספאם:** עד 5 פניות ביום לכל מספר טלפון (כשמחובר KV), ועד 2 פניות בשיחה דרך הסוכן.
- **Webhook:** רק HTTPS, בלי מעקב אחרי הפניות (redirects), עם timeout של 5 שניות. אם מגדירים
  `TICKET_WEBHOOK_SECRET`, הוא נשלח בכותרת `X-Ticket-Secret`, וכדאי שהצד המקבל יבדוק אותו.
- **CI** מריץ בדיקות, `npm audit` ובנייה בכל push. **Dependabot** מעדכן תלויות כל שבוע.
- הריפו **פרטי**. לא מפרסמים אותו ולא מעבירים את התיקייה לריפו הציבורי של מדיניות הפרטיות.

## פרטיות
הבוט שומר את מספר הטלפון ואת שם הפרופיל של הלקוח בפניות. כדאי להוסיף למדיניות הפרטיות
סעיף על פניות שירות בוואטסאפ (Meta ו-Kapso מעבדים את ההודעות).
