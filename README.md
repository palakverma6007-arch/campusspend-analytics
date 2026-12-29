# CampusSpend — spending analytics dashboard
AI-assisted educational project. The example CSV is fictional.

## Features
Validates CSV dates and non-negative decimal amounts, summarizes category/day/month, compares a configurable budget and produces an interactive HTML report (search daily dates). Uses standard-library Python only and no external network service.
## Run
`python analyze.py --budget 1000`, then open report.html. Use `python analyze.py other.csv --budget 2500` for an anonymized dataset with columns date, category, amount. Run `python -m unittest -v`.
## Demonstration
The sample totals INR 820 across nine expenses, with INR 180 remaining against the illustrative budget of INR 1,000. This result is recomputed by code and does not represent real student spending.
## Scope
Learning prototype; no forecasts or financial advice. Do not upload private financial data. Review and accurately attribute the AI-assisted build before submission.
