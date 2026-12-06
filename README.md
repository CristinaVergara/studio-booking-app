# STUDIO · Booking app

A class booking and payments web app for a yoga and wellness studio inside a concept store in Pucón, Chile. Students buy a plan and book their classes; the studio owner manages the schedule, approves payments and follows attendance from her own panel.

Live for the client at `studio.catherinekinast.cl`. This repository is a public copy of the code: client emails, account identifiers and keys are not included.

<p>
  <img src="docs/schedule.png" alt="Student app: weekly schedule with available spots" width="32%">
  <img src="docs/login.png" alt="Sign in with a one-time code sent by email" width="32%">
  <img src="docs/transfer-sent.png" alt="Bank transfer receipt sent for review" width="32%">
</p>

![Owner panel: today's classes and transfers waiting for approval](docs/panel.png)

## The problem

Bookings happened over WhatsApp. The owner kept track of who paid, how many classes each student had left and who was coming to each class by hand. Payments were bank transfers she had to match against messages and screenshots.

## What I built

**For students (mobile first)**
- Sign in with a 6-digit code sent to their email. No passwords to remember or reset.
- Weekly schedule with the spots left in each class, booking in two taps and an automatic waiting list when a class is full.
- Plans per discipline (monthly, quarterly, biannual) with credits and an expiry date.
- Payment by bank transfer: the student uploads a photo or PDF of the receipt, and the classes are added to her plan once the owner approves it.
- Free cancellation up to 24 hours before the class; after that, the class is not refunded to the plan.
- "My classes" with upcoming bookings, history, notices and an "add to calendar" link.

**For the owner (desktop panel)**
- Today: classes of the day, attendance, bookings this week, active students and transfers waiting for approval.
- Receipts open right in the panel, with approve and reject buttons. Approving loads the classes and notifies the student; a new transfer also triggers an email to the owner.
- Weekly schedule and calendar: add, move or cancel a class, change its capacity or add a one-off class. Affected students are notified and their classes are returned.
- Students, plans and prices, disciplines, teachers, cancellation window and bank details, all editable without touching code.

## How it works

- **Cloudflare Workers** serves the app and the API from the same domain. The front end is a single HTML file with vanilla JavaScript.
- **Shared business rules.** `src/core.js` holds every rule (capacity, waiting list, credits, expiry, cancellation window) and runs in both the server and the browser. The browser uses it to draw the screens; only the server can change data.
- **Cloudflare D1 (SQLite)** stores the studio state as a versioned document, plus login codes, sessions and receipts. Every write checks the version, so two people booking the last spot at the same time cannot both get it.
- **Security and privacy.** Login codes and session tokens are stored only as hashes, codes expire in 15 minutes and lock after 5 wrong attempts, and every write requires a custom header. A student only receives her own data: other students' bookings arrive anonymized, and receipts are served only to their owner and to the studio.
- **Chile time everywhere.** Dates and the 24-hour rule use America/Santiago on both server and browser.
- **Email** through Resend, from a sending subdomain so the studio's existing mailboxes were not touched.

## Process

1. Mapped with the owner how bookings, plans and payments worked day to day.
2. Designed the student flows and the owner panel in Figma, with an interactive prototype.
3. Built a clickable demo with sample data and presented it to the client, then adjusted the rules (12 spots per class, 45-day monthly plan, 24-hour cancellation).
4. Moved the demo to a real back end, wrote automated tests and deployed it on the client's domain.
5. Replaced the WhatsApp booking buttons on the client's Shopify store with links to the app.

## Tests

`tests/test_api.py` checks 31 scenarios against a local server: sign-in and code lockout, permissions, receipt privacy, double approval, capacity and waiting list, the 24-hour rule and logout. `tests/test_ui.py` runs the full student and owner flows in a browser with Playwright.

## Run it locally

```bash
npm install
python3 build.py                          # builds public/index.html from ui/base.html + src/core.js
printf 'DEV_SHOW_CODE=1\n' > .dev.vars    # shows the login code on screen instead of emailing it
npx wrangler dev                          # http://localhost:8787 · owner panel: sign in with ADMIN_EMAILS
python3 tests/test_api.py run1
```

## Stack

JavaScript · Cloudflare Workers · D1 · Resend · Playwright

## Next

Online card payments with Flow (Chilean payment gateway) and 1:1 session scheduling.

---

Design and development: Cristina Vergara · Studio Karün
