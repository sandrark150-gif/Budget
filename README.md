# My Budget Analyzer — Netlify

## Features
- Daily income and expense log, daily/weekly/monthly summaries
- Monthly budget and simple spending-rate forecast
- Debt/loan tracker and outstanding balance summary
- Emergency fund target, deposits, withdrawals and essential-expense runway estimate
- Recurring payment reminders through Telegram
- Add income/expenses directly from Telegram
- CSV export

## Deploy
1. Upload this folder to a GitHub repository.
2. In Netlify choose **Add new project → Import an existing project**.
3. Select the repository. Build command can be blank; publish directory is `.`.
4. Deploy. Netlify Functions and Netlify Blobs are used for Telegram integration.

## Configure Telegram
1. Create a bot with [@BotFather](https://t.me/BotFather), copy its token.
2. Send `/start` to your bot, then obtain your numeric Telegram chat ID. For a private bot, `getUpdates` after sending `/start` will show `message.chat.id`.
3. In Netlify → Site configuration → Environment variables, add:
   - `TELEGRAM_BOT_TOKEN` = token from BotFather
   - `TELEGRAM_CHAT_ID` = your numeric private chat ID
   - `TELEGRAM_WEBHOOK_SECRET` = a long random secret string (letters/numbers/underscore/hyphen)
4. Redeploy after setting variables.
5. Set `YOUR_BOT_USERNAME` in the final script tag in `index.html` to your bot username, without `@`.
6. Register the webhook. Open this URL in a browser after replacing placeholders:
   `https://api.telegram.org/botYOUR_TOKEN/setWebhook?url=https://YOUR_SITE.netlify.app/.netlify/functions/telegram-webhook&secret_token=YOUR_WEBHOOK_SECRET`
   Do not share this URL; it contains your bot token. Prefer running the equivalent POST request privately rather than pasting it into public places.
7. In Telegram send `/start`.

## Telegram button menu
After sending `/start` once, use the persistent buttons in Telegram:
- **➕ Add Expense** — starts an expense entry
- **💰 Add Income** — starts an income entry
- **📊 Monthly Summary** — shows this month’s Telegram-entered totals
- **❌ Cancel** — cancels an entry in progress
- **❓ Help** — shows instructions

After choosing Add Expense or Add Income, enter the amount, category and optional note as one message. Example: `250 food lunch`. The amount must be positive. The first word after amount is used as category; remaining text is saved as the note. Slash commands are no longer needed for adding transactions.

## Recurring reminders
Add recurring payment entries in the app. The current UI stores recurring entries in this browser's local storage; to enable server-side scheduled reminders across devices, each recurring entry must also be synced to the `/.netlify/functions/recurring-api` endpoint. The provided API and scheduled function are included, but this starter frontend does not yet wire the recurring form to that API. The schedule runs daily at 08:30 India time. Verify scheduled function execution in Netlify logs.

## Data and security notes
- Browser-entered transactions, debt records and emergency-fund records are stored in localStorage on this device/browser. Export CSV and keep backups.
- Telegram-created transactions are stored in Netlify Blobs and loaded using the Sync button.
- This is a personal-use starter. The Telegram webhook validates Telegram's secret-token header and restricts messages to the configured chat ID. The read-only sync endpoint exposes the configured chat's Telegram entries; use a private Netlify site or add authentication before using sensitive records on a public site.
- Do not put bot tokens in frontend code or commit them to Git.
- Browser localStorage is not cloud backup and may be cleared by the browser.
- Debt tracker records are manual tracking only; interest/debt-free projections are not calculated.
- Forecast is a simple estimate (month-to-date expense divided by elapsed days, multiplied by days in month), not financial advice.


## Expected expenses

You can record planned future expenses in the web app under **Expected expenses**, with an amount, category, due date, and note. Planned items are kept separate from actual expenses. The Telegram bot also has an **Expected Expense** button; after tapping it, enter `amount category YYYY-MM-DD optional-note` (for example, `1200 rent 2027-01-05 January rent`). Use **Sync Telegram entries** in the app to import these plans. The Telegram monthly summary includes expected expenses due in the current month.

## Google Sheets backend (shared database)

The project now includes `google-apps-script.gs` and a Netlify proxy function at `netlify/functions/sheets-api.mjs`. Google Sheets stores transactions, expected expenses, recurring entries and budget settings. Telegram expense/income entries and expected expenses are written to Sheets when the backend is configured. The website has **Sync with Google Sheets** and **Restore from Google Sheets** controls in the Telegram setup section.

### A. Create the spreadsheet and Apps Script API
1. Create a new Google Spreadsheet, for example **Budget Analyzer Database**.
2. In the spreadsheet, open **Extensions → Apps Script**.
3. Replace the editor contents with the full contents of `google-apps-script.gs` from this project, then Save.
4. In Apps Script open **Project Settings → Script Properties → Add script property**.
   - Property: `API_SECRET`
   - Value: create a long random secret (at least 32 characters). Keep it private.
5. In **Project Settings**, set the time zone to `Asia/Kolkata`.
6. Select **Deploy → New deployment → Web app**.
   - Execute as: **Me**
   - Who has access: **Anyone**
   - Deploy, authorize the requested spreadsheet permissions, and copy the Web app URL ending in `/exec`.

### B. Configure Netlify
Add these environment variables in Netlify → Project configuration → Environment variables:
- `SHEETS_WEB_APP_URL` = the Apps Script Web app `/exec` URL
- `SHEETS_API_SECRET` = exactly the same secret as Apps Script `API_SECRET`

Keep the existing Telegram variables (`TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `TELEGRAM_WEBHOOK_SECRET`). Redeploy Netlify after saving environment variables.

### C. First sync
1. Open the deployed Budget Analyzer website.
2. Go to **Telegram setup**.
3. Press **☁️ Sync with Google Sheets** to upload this browser's current transactions, expected expenses, recurring entries and budget settings.
4. On another device/browser, press **↻ Restore from Google Sheets** to load the shared records.
5. From then on, sync after entering web-app records. Telegram entries are sent directly to Sheets when the Apps Script connection is configured.

### Daily allowance and overspending alerts
- Set a monthly budget in the website header.
- Daily allowance = (monthly budget − recurring payments due that month − expected expenses due that month) ÷ calendar days in that month.
- The daily summary shows the allowance, actual spend and amount over the limit.
- Telegram expense entries request a fresh Sheets daily summary and warn when the day's actual expenses exceed the calculated allowance. The warning shows the total overspend amount.
- This is a daily allowance calculation; it does not roll unused allowance forward to later days. Recurring and expected items are excluded from ordinary daily spend and deducted before calculating the allowance.

### Important sync behavior and limitations
- The **Sync with Google Sheets** action replaces the Transactions, ExpectedExpenses and Recurring sheet tabs with the current browser's corresponding lists. Before the first sync, choose one browser as the initial source of truth. Avoid syncing two different browser copies over each other; use **Restore from Google Sheets** on secondary devices first.
- Debt and emergency-fund records remain browser-local in this version; they are not part of the Sheets sync yet.
- Apps Script Web Apps set to Anyone are reachable publicly, but writes require the secret. Treat `API_SECRET` as a password and never put it in `index.html` or share it. If it is exposed, rotate it in both Apps Script Script Properties and Netlify environment variables.
- Google Apps Script quotas and execution limits apply. This is a personal finance starter, not a regulated accounting system. Keep periodic spreadsheet backups.

## Google Sheets is the primary shared database (all financial records)

The current Google Sheets edition stores and restores these records in the spreadsheet: transactions (web and Telegram), expected expenses, recurring payments, debt/loan records, emergency-fund target and balance, emergency-fund activity history, monthly budget, daily-limit override, and currency setting. The web app loads the spreadsheet at startup and automatically saves changes after edits once the initial load/migration completes. If the spreadsheet is empty and this browser has existing records, it migrates those browser records into Sheets on first connection. After the migration, use Google Sheets as the source of truth and avoid editing the same records concurrently from multiple browsers while a save is in progress.

Apps Script creates the tabs `Transactions`, `ExpectedExpenses`, `Recurring`, `Debts`, `EmergencyFund`, `FundHistory`, and `Settings`. Re-deploy the Apps Script web app as a new version after replacing its code. Keep `API_SECRET` in Apps Script Script Properties and set the matching `SHEETS_API_SECRET` plus the deployed `/exec` URL in Netlify. Do not share the spreadsheet publicly; the Apps Script endpoint is protected by the shared secret, and the Netlify function keeps that secret server-side.


## Telegram full-control menu and PDF exports (updated)
The Telegram bot can operate the shared Google Sheets records without opening the website. The menu supports:
- Add income and expenses (with daily allowance / overspend warning)
- Add expected expenses with due date
- Monthly summary and record counts
- Add debt records
- Add emergency-fund deposits or withdrawals
- Set monthly budget and daily-limit override
- Export transaction reports as PDF and receive the PDF directly in Telegram

### Telegram PDF export
Tap **📄 Export PDF**, then send two dates separated by a space:
`2026-12-01 2026-12-18`
The bot creates a PDF from the Google Sheets `Transactions` tab for the inclusive date range and sends it as a Telegram document. It includes transaction rows, income, expenses and net balance.

### Telegram guided actions
- **💳 Add Debt**: `debt name original outstanding rate-percent EMI YYYY-MM-DD`
  Example: `Car loan 500000 320000 9.5 12000 2027-01-05`
- **🏦 Fund Update**: `add 500 monthly savings` or `withdraw 200 emergency`
- **⚙️ Set Budget**: enter a monthly budget amount
- **📅 Daily Limit**: enter a fixed daily limit; enter `0` to return to automatic calculation
- **📚 View Records**: displays counts and current budget from Sheets

After replacing the project, replace the Apps Script code with the included `google-apps-script.gs` and deploy it as a **new version**. Then redeploy Netlify. Keep the webhook URL and existing Telegram secrets if unchanged. The bot requires `SHEETS_WEB_APP_URL` and `SHEETS_API_SECRET`; Telegram data actions fail with an explicit message if Sheets is unavailable rather than claiming cloud storage succeeded.


## Important reliability and security notes (fixed build)
- Google Sheets is the authoritative store. Browser sync now merges rows by stable record ID instead of clearing/replacing entire tabs, so Telegram-created records are not erased by a stale browser snapshot.
- Browser-side deletions are sent as ID-based tombstones and applied in Sheets.
- PDF date validation uses a real YYYY-MM-DD pattern.
- Telegram failures are logged and a concise error is sent to the authorized chat when possible.
- Telegram menu includes recurring-payment creation and emergency-fund target setting. View Records shows recent transactions as well as totals.
- Daily-limit calculations use monthly budget less planned recurring and expected expenses, unless a fixed daily override is set. Every newly recorded expense receives the resulting daily total and overspend warning in Telegram.

### Deploy safely
1. Replace the Apps Script project with `google-apps-script.gs`, set the Script Property `API_SECRET`, and redeploy the Web App.
2. Set Netlify environment variables: `SHEETS_WEB_APP_URL`, `SHEETS_API_SECRET`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, and `TELEGRAM_WEBHOOK_SECRET`.
3. Rotate any webhook secret previously shared in a chat or support transcript. Update `TELEGRAM_WEBHOOK_SECRET`, then register the webhook again with Telegram using the new secret token.
4. Deploy the Netlify site and functions, then test `/start`, add expense, summary, recurring payment, fund target, and PDF export with a short date range.
5. Keep a backup copy of the Google Sheet before first deployment. Do not run an old version of the website against the new spreadsheet backend.

### Telegram input formats
- Expense/income: `amount category optional note`
- Expected expense: `amount category YYYY-MM-DD optional note`
- Recurring: `name amount YYYY-MM-DD monthly|weekly|yearly reminder-days`
- Debt: `name original outstanding rate-percent EMI YYYY-MM-DD`
- Fund update: `add|withdraw amount optional note`
- PDF export: `YYYY-MM-DD YYYY-MM-DD`

## Website PIN login and Telegram recovery

This build adds a six-digit website PIN gate. The PIN is set or changed from the authorized Telegram bot using **🔐 Reset Website PIN**. The PIN is stored server-side as a salted scrypt hash in Netlify Blobs; it is not stored in the website's local storage or source code. The website session token is kept in `sessionStorage`, expires after 8 hours, and can be ended with **Lock website**. Five incorrect PIN attempts from the same client IP trigger a 15-minute cooldown.

To unlock without entering the PIN, choose **🔓 Unlock Website** in the authorized Telegram bot. The bot sends a one-time six-digit code that expires after 5 minutes; enter it using **Telegram unlock** on the website. The code can only be redeemed once. Resetting the PIN invalidates existing website sessions.

The Netlify Sheets API now requires a valid website session token. No additional environment variables are required beyond the existing Telegram and Google Sheets variables. Deploy the updated site and Netlify functions together. On first use after deployment, open the bot and choose **Reset Website PIN** to create the initial PIN.

Security note: this is an access-control gate for the web app and its Netlify Sheets API, not device-level encryption. Anyone with access to an already-unlocked device/browser profile may be able to inspect browser-rendered data. Protect the Google account and spreadsheet separately, and keep Telegram account access secure. The PIN is sent as a Telegram message during setup/reset; delete that message from the chat after the bot confirms the reset.
