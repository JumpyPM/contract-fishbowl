# Contract Fishbowl

A free, open-source contract tracker that runs entirely in your browser. Every contract swims in one
"fishbowl": **fish size = ceiling**, **colour and badge = health**. Click any fish for the full record.

**Live:** https://jumpypm.github.io/contract-fishbowl/ — choose **Explore the demo** for a filled-in sample
portfolio (no sign-up, no API key), or **Start with my own data**.

## What it does

- **Contract types:** IQCs (indefinite quantity umbrella contracts, with a ceiling and ordering period),
  task orders under them, standalone contracts, and subcontracts (subks) linked to what they support.
- **Money and time:** ceiling, obligated, spent; utilization against the ceiling (for an IQC, the task
  orders' ceilings ÷ the IQC ceiling); period of performance (PoP) with time elapsed vs. spending.
- **Health, worked out automatically** from flags: past-due payments (owed to you or by you), renewal or
  option deadlines, PoP ending with no renewal planned, planned start passed before signature, ceiling
  nearly or fully used, spending ahead of time or above obligated funds, overdue steps, and flags you add
  yourself. Any serious flag = **At risk (!!)**, other flags = **Watch (!)**, none = **Healthy (✓)**.
- **Stages:** drafting → negotiation → compliance review → signature → execution → renewal/option →
  closeout → closed, on a pipeline board (drag a card or use its menu) and on each contract's page.
- **Steps and reminders:** each step (review, sign, renew, set meeting, submit, approve, pay) has an owner
  and date. Reminders drafts one email per person; copy it, open it in your mail app, save it as an
  Outlook draft, or send it from Outlook **after confirming**. A step can wait for another step (on the
  same contract or its parent); waiting steps are left out of reminders by default. You can also write
  your own reminder.
- **Spreadsheet import:** bring in hundreds of contracts from Excel (.xlsx), CSV or rows pasted from Excel,
  Google Sheets or Smartsheet. Any column names: the import guesses which column is which, remembers your choices,
  flags unreadable dates, amounts and missing parents, and matches existing contracts by number so re-importing
  updates rather than duplicates. Templates are in [`public/templates`](public/templates). For Smartsheet, export the
  sheet to Excel and import that file (Smartsheet's API can't be called from a browser-only app).
- **AI helpers (optional, your own Claude API key):** paste a contract or modification and Claude fills in
  the record, deadlines, payments, subks and unusual terms for you to review; Claude drafts the reminder
  emails; and Claude writes a portfolio briefing.
- **Pick your pets:** fish in a bowl, hamsters in a cage, or lizards in a terrarium. Same meaning, different animals.
- Closed contracts stay visible in the Closed column of the pipeline and a Closed section of the contracts list.
- CSV export, JSON backup and restore, light and dark themes, reduced-motion support.

## Privacy

There is no server and no account. Data is stored in your browser's local storage. Contract text goes
only to Anthropic's API, with your key, when you use an AI helper. Email goes through your own Microsoft
account if you connect Outlook; the app asks only for permission to create drafts and send mail, never
to read mail. The demo keeps its data separately and sends nothing anywhere.

## Outlook setup (for whoever deploys it)

Sending needs a Microsoft Entra ID app registration of type **Single-page application**, with the
deployed URL (for example `https://jumpypm.github.io/contract-fishbowl/`) as a redirect URI, and the
delegated permissions `User.Read`, `Mail.ReadWrite` and `Mail.Send`. Put its client ID in
`src/config.ts` (built in) or in Settings → Outlook (per browser).

## Develop

```bash
npm install
npm run dev
```

`npm run build` makes a static site in `dist/`. Pushing to `main` deploys to GitHub Pages through
`.github/workflows/deploy.yml` (Settings → Pages → Source: GitHub Actions).

All names, organizations and figures in the demo are invented.

## License

MIT
