# Company File

Company File answers a question about a public company. Each claim cites a filing the company already submitted.

## What you do

1. You type a company name. A common name, such as Apple, matches the legal name.
2. You ask a question in your own words.
3. You read the answer, the file type, the form, the filing date, the location, and the quote.

## Where the answer comes from

The app stores three public SEC files for each company.

- JSON from the companyfacts API. Figures such as revenue come from these tags. The model does not choose the number.
- HTML for the latest 10-K and 10-Q. The 10-K quotes Item 1, Item 1A, or Item 7. The 10-Q quotes Item 2, or Item 1A when that item exists.
- PDF for the glossy annual report. The EDGAR form is ARS. The citation is a page and a quote.

Version 1 holds 15 US companies that have all three files.

## When the app stops

- The company is private or unknown. Stripe is private. It has no annual filing.
- The stored files do not contain the answer. The app refuses. It does not invent a number.
- The JSON value and the PDF text disagree. The app shows both. It does not pick a winner.

## Eval

Run this command from the repo root.

```bash
API_ORIGIN=https://company-file-staging-api.ese-erigha.workers.dev COMPANY_ID=microsoft pnpm --filter evals eval
```

The command prints route hits, figure hits, HTML top 5, PDF top 5, median latency, and tokens. It also prints recall, precision, citation accuracy, refusal accuracy, and figure accuracy.

The command stops with an error when any of those five scores falls by more than 0.02 below `apps/evals/baseline.json`.

A question the files do not contain returns "The stored files do not contain the answer."

When the JSON value and the PDF text disagree, the app shows both. It does not pick a winner.
