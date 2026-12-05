// Knowledge base for the AI support agent.
// Source: the published privacy policies and account-deletion page in this
// repository. Update this file when an app changes, then run `kapso push`.

export const SUPPORT_EMAIL = "maor169@gmail.com";
export const POLICY_SITE = "https://maor169.github.io/privacy-policy";

export const KNOWLEDGE = `
# KeyQuest Studio / 1ClickSoft — app knowledge base

Support email: ${SUPPORT_EMAIL}
Privacy policies: ${POLICY_SITE}/

## קנייה חכמה (Smart Shopping List) — Android shopping-list app (Hebrew)
- Shared shopping lists that sync across devices and with invited family members.
- Price comparison between Israeli supermarket chains (runs on an external server, no personal data sent).
- Sign-in: Google Sign-In for sync, or guest mode (temporary anonymous ID, no personal data, no sync).
- Data stored: Google name/email/photo (only if signed in) and list contents, in Firebase (Google).
- Data is not sold or shared with other third parties. Not intended for children under 13.
- Delete account: from inside the app, or email ${SUPPORT_EMAIL} with subject
  "בקשה למחיקת חשבון — קנייה חכמה". Deletes all lists, items and linked Google account data.
  Email requests are handled within 7 business days.
- Policy: ${POLICY_SITE}/

## TripTogether — Android collaborative trip-planning app (package com.maor1.trip_together)
- Plan trips with a group: destinations, dates, activities, schedules, votes, group chat with reactions,
  trip photos, maps, weather, travel advisories, events and recommendations, PDF export.
- Join a friend's trip with the trip's invite code.
- Sign-in: Google Sign-In or guest (anonymous Firebase account).
- Optional permissions: location (maps, nearby content, weather), notifications (trip chat, reminders).
  Both can be turned off in Android settings. Photos are picked one by one via the system picker.
- Premium purchases (when available) go through Google Play (and RevenueCat). We never see card details.
  Refunds for Google Play purchases are requested through Google Play.
- No ads, no selling of data.
- Delete account: in the app, Profile → scroll to Delete Account → Delete Permanently.
  Or email ${SUPPORT_EMAIL} with subject "TripTogether account deletion request" and the account email.
  Deletes profile, trips you own (with their messages and media), and content you wrote in shared trips.
  Content created by other members stays in their trips.
- Policy: ${POLICY_SITE}/triptogether.html

## WoodFit Puzzle — single-player offline puzzle game for Windows (Microsoft Store)
- Fully offline, no account, no ads, no in-app purchases, collects no personal data.
- Progress and settings are stored locally on the Windows device only.
- To remove local data, uninstall the game. Install/update issues go through the Microsoft Store.
- Policy: ${POLICY_SITE}/woodfit-puzzle.html
`.trim();
