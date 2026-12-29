# CampusSpend
**A frontend-only personal expense analytics workspace.** A polished, offline-first web application for exploring fictional student spending records, budgeting by month and organizing an expense ledger. Runs entirely in the browser using native HTML, CSS and JavaScript; no backend, login, or external analytics/charting dependencies.

## Dashboard preview

![Desktop overview showing monthly KPIs, expense trends and category breakdown](docs/dashboard.png)
[View mobile dashboard screenshot](docs/mobile.png) · [Monthly history preview](docs/history.png) · [Validation details](docs/VALIDATION.md)

## Core features

- Monthly total spent, budget utilization, remaining balance, average transaction and month-over-month comparison.
- Daily SVG charts with textual daily totals, peak spend day, active-day count and previous-month total; category donut and exact values.
- Transaction creation, editing and confirmed deletion, together with persistent browser storage.
- Search, category/month filtering, selectable sorting, pagination and filtered totals.
- CSV import with RFC-style quoted values, row-level validation, strict headers, preview, duplicate detection and all-or-nothing validation; CSV export of selected month/filter and a template.
- Individual monthly budgets and optional category limits, including overspend indicators and allocation checks.
- Selectable 3-, 6- or 12-month spending/budget history and a transparent straight-line pace estimate for the current month only.
- Repeated expense-pattern analysis based on merchant/category appearing in consecutive observed months, with consistent/variable amount indicators.
- Full-ledger JSON backup/restore with a versioned schema, validation, preview, and explicit replacement confirmation.
- Dark/light theme, responsive mobile transaction cards, semantic HTML, keyboard-operable native dialogs, focus indicators and status announcements.
- Built-in fictional sample data spanning three relative months; no student or personal financial records.

## Getting started

Requires a modern browser. Use a static HTTP server (recommended for stable browser storage):

```bash
python -m http.server 8080
```

Open http://localhost:8080. Alternatively open `index.html` directly; local-storage behavior for file URLs varies across browsers. The application can be deployed as static files to GitHub Pages or any static hosting service. No build or npm dependencies are needed to use it.

## Example workflow

1. Select a reporting month and inspect the trend and category breakdown.
2. Click **Add expense**, choose a category and enter a description/date/amount.
3. Click the pencil beside the monthly budget to set a month-specific overall limit. Set optional category limits from the breakdown.
4. Explore history over 3, 6 or 12 months and repeated expense patterns based on recorded data.
5. Search, filter, sort, edit or delete a transaction. The monthly overview deliberately describes the full month, while the expense table reflects the selected filters.
6. Use **Export CSV** to download the currently filtered records; use **Import CSV** and its template to add a new, validated dataset.
7. Use **Full backup** to download all ledger history and budgets together; restore a valid backup only after reviewing its preview.
8. Reload the page: data, budget edits and theme persist locally. Use **Reset demo data** only after exporting records you need.

### CSV format

```csv
date,merchant,category,amount,note
2026-12-05,Campus canteen,Food & dining,120.50,Fictional example
2026-12-08,Metro pass,Transport,350.00,
```

Allowed categories: Food & dining, Transport, Learning, Shopping, Entertainment, Essentials, Other. Amounts are positive decimals with at most two decimal places; date must be a valid ISO date from 1900 to 2099. Every row is validated before it can be imported. If any row fails, nothing is imported. Exact transaction duplicates (date, description, category, amount, note; case-insensitive text) are skipped. Export escapes CSV special characters and prefixes text beginning with spreadsheet formula operators to prevent accidental formula execution.

## Technical design

```
index.html / styles.css
        |
src/app.js  ── UI events, renderers, dialog workflows, storage & files
        |
src/engine.js ── date/currency validation, CSV state machine,
                 deduplication, filtering, monthly aggregation
        |
browser localStorage (versioned, validated JSON)
```

- Domain logic is independent of the DOM and testable using Node's standard test runner.
- Currency is stored as integer paise; conversion to formatted INR occurs only at the UI and CSV boundary.
- Browser-generated SVG and CSS charts keep the runtime dependency-free. Text equivalents are available for chart data.
- User text is inserted using DOM `textContent`, not untrusted HTML. Data never leaves the browser unless the user explicitly exports a local CSV file.
- Data limits: 10,000 total transactions, 2 MB maximum per CSV import, 8 MB maximum JSON restore. Full backup preserves month-specific budgets and category limits, with older backups retaining compatibility. Corrupted stored data is rejected and replaced by demo data. Storage failure is surfaced, and CSV export remains available.

## Validation

Pure domain tests require Node.js 18+:

```bash
npm test
```

Optional real-browser smoke tests require Node.js 18+, Playwright and Chromium:

```bash
npm install
npx playwright install chromium
npm run test:browser
```

Set `CHROMIUM_EXECUTABLE` to an existing compatible Chromium binary instead of downloading one. The browser test starts an ephemeral loopback static server, exercises the actual app and uses isolated browser state; it does not contact an external website. Tested scenarios include initial charts, pagination, search, expense create/edit/delete, persistence, budgets, CSV validation/import/deduplication/export, history and repeated expense patterns, confirmed JSON backup/restore, category limits, dark mode and narrow viewport layout.

### Additional analytics

**Pace estimate:** current month only, available after seven elapsed days with recorded spending. Estimate = observed spending through today × days in month / elapsed days. Future-dated entries do not influence it.

**Repeated patterns:** groups by case-insensitive description and category, requiring transactions in both the selected and previous month; examines at most three consecutive months. A pattern is consistent if each active month total is within 10% of the mean. Patterns are observations, not predicted obligations.

**Category budgets:** optional monthly limits do not replace the overall budget. An allocation warning appears if their sum exceeds the overall limit.

The original Python-generated HTML report remains under `legacy/` for historical comparison; it is not required for this frontend application.

## Limitations and attribution

Educational portfolio work, not financial advice or a production banking service. No account, cloud sync, authentication, currency conversion, scheduling recurring payments or encryption. Pace estimates are simple period-to-date arithmetic, not model-based forecasts; recurring-pattern signals do not identify contractual subscriptions. Browser storage can be cleared or accessed by users of the same browser profile; export a CSV backup and avoid storing private financial data. Sample records are fictional. Implementation and documentation received AI assistance; the student should review, run and explain the work and follow the institution's disclosure requirements.
