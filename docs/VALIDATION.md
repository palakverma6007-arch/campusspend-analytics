# Verification record

## Automated checks

- Domain logic: **19/19 tests passed** using Node's standard test runner. Covers leap years, decimal precision, transaction validation, quoted CSV, invalid rows/headers, duplicate handling, round-trip CSV, spreadsheet formula safety, search/category/month filters, budget arithmetic, empty months and storage schema recovery, period calculations and projections, repeated merchant/category patterns, versioned JSON backups and category limits.
- Browser entry point: **15/15 smoke scenarios passed** in headless Chromium with Playwright, using a temporary local HTTP server. No uncaught page errors. The scenarios check dashboard/charts, search/pagination, create/update/delete, reload persistence, per-month budget, category limit overspend/persistence/removal, configurable history and repeated expense details, invalid/valid CSV import and deduplication, CSV export, full-ledger backup and confirmed restore, dark-theme persistence, and 390px mobile viewport overflow.
- Legacy Python report: existing unit tests checked independently; the legacy implementation is not a runtime dependency of the SPA.
- Desktop and mobile screenshots were captured directly from the functioning dashboard with fictional sample records.

See `npm test` and `npm run test:browser` instructions in the README to reproduce. The optional browser test dependency is not required by the standalone application.

## Scope

No public deployment or external service was exercised during local validation. No formal security audit or cross-browser accessibility certification was performed. The screenshots are local verification evidence, not proof of personal financial activity.
