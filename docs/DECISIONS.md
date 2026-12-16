# Decisions agreed with the owner

Changes to or clarifications of BUILD_BRIEF.md, newest last.

| Date | Decision |
| --- | --- |
| 2026-12-14 | Offer wording for the three templates approved as drafted. |
| 2026-12-14 | Chester uses the Manchester contact details until it has its own. |
| 2026-12-14 | Logo: sage butterfly traced from the clinic artwork; app icon is the butterfly on white. |
| 2026-12-14 | **Receptionists share one login: manchester@dermaskin.co.uk.** No individual names; the app and audit log show "Receptionist" plus the site. The owner accepts that actions can't be traced to an individual receptionist. |
| 2026-12-14 | Manager login: vik@dermaskin.co.uk (the only manager). |
| 2026-12-15 | **DNS for dermaskin.co.uk is managed at IONOS, not 123-Reg.** All DNS instructions (Resend records, loyalty.dermaskin.co.uk) target IONOS. Only add new records; never change existing ones. |
| 2026-12-15 | Supabase free plan: email templates are edited after custom SMTP (Resend) is configured; no plan upgrade and no send-email hook. |
| 2026-12-15 | **Refunds do not give back what was used on that bill**: a £50 reward, offer or voucher spent on a refunded visit stays used (owner's decision). |
| 2026-12-15 | If a refund takes back stamps behind a £50 reward that was already used, the clinic absorbs it (logged) and the patient can earn that card's £50 again by refilling it. |
| 2026-12-15 | "Remove stamps" is for stamps given by mistake; a wrong amount on a visit is fixed by refunding that visit and recording it again. Paper card transfers are limited to 30 stamps at a time. |
| 2026-12-15 | Offers: only the manager can send the seasonal offer ("manager picks when"); any staff can approve the birthday and we-miss-you lists. *(Replaced 2026-12-16: only the manager sends any offer.)* Patients already holding a live seasonal offer are not sent another; a we-miss-you offer goes at most once every 6 months. Patients who have never visited are not on the we-miss-you list. |
| 2026-12-15 | Offer wording guard blocks: Botox and brand names, botulinum, toxin, "tox", anti-wrinkle, wrinkle injections/relaxing, prescription, POM, jab, injectables. Fillers and facials are allowed. |
| 2026-12-15 | Refer tab shows friends only as "A friend joined on <date>" with a status; never their name or details. "Earned" counts thank-you vouchers issued and not withdrawn. Invite links use the address the app is opened on (or SITE_URL once the custom domain is live). |
| 2026-12-15 | Contact shows one block per set of contact details ("Manchester and Chester" while they share them). Emergency is open without signing in. Emergency wording lives only in src/content/emergency.ts (approved by the owner 2026-12-15). A "Book online" button appears when BOOKING_URL is set in src/content/contact.ts. The home page sends signed-in patients to their card and staff to reception; the technical system check moved to /status. |
| 2026-12-15 | **Account deletion is immediate** once the patient types DELETE on "Delete my account": their card, stamps, rewards, offers and sign-in are removed; the audit log keeps only "account deleted" with no name or contact details. Referral history on the friend's side shows "a friend" only. |
| 2026-12-15 | **3-year retention runs automatically every night (03:17 UK-ish, Vercel cron)**: accounts with no visit and no sign-in for 3 years are deleted the same way (up to 200 a night). It only runs when CRON_SECRET is set in Vercel. |
| 2026-12-15 | The manager adds, renames and removes staff logins and sites in Settings → Staff and sites. A removed login stops working straight away. The manager can't remove their own login or the last manager; the last open site can't be closed. Staff emails can't be patient emails. Staff see whether a patient has offers on or off but only the patient can change it. |
| 2026-12-15 | **Install link: loyalty.dermaskin.co.uk/install** (also linked from the home page and Settings). Where the phone allows it (Chrome/Edge on Android, most Android browsers) it shows one "Install the app" button that opens the phone's own install box; elsewhere it shows the exact taps for that phone (Samsung Internet, iPhone Safari, links opened inside WhatsApp/Instagram etc.), plus a QR code to put it on another phone. Phones don't allow a link to install an app by itself. |
| 2026-12-16 | **Only the manager sends offers, of every kind** (birthday, we-miss-you, seasonal). Reception no longer sees the Offers screen or the patient lists; they still redeem offers patients have activated. Enforced in the database too. |
| 2026-12-16 | **Sending offers takes two steps**: 1) tick each patient (nobody ticked to start with; "Tick all" is available but must be pressed); 2) a summary of the offer, amount and every name, then "Confirm: send to N patients". The server refuses a send that didn't come through the confirm step. |
| 2026-12-16 | No offer is ever sent automatically, birthdays included. The only discount a patient gets without staff action is the £20 welcome coupon (on a bill of £120+) when they join through a friend's invite link. |
| 2026-12-16 | **Personal offers**: the manager can send a one-off £ offer (£1–£500) to one chosen patient, e.g. friends and family or a thank-you to a frequent referrer (Offers → "Personal offer for one patient", or "Send a personal offer" on the patient's history). Two steps: write it, then check the summary and confirm. Same wording check as other offers. Friends and family is handled this way (one-off offers sent when the manager chooses), not as a standing discount. |
| 2026-12-16 | **A visit where a personal offer is used earns no stamps** (owner's decision). Shown to the patient on the offer, to reception in the breakdown, and enforced in the database. |
| 2026-12-16 | A personal offer still reaches a patient who switched general offers off: it is a personal arrangement, shown only in their app (no email or text). |
