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
