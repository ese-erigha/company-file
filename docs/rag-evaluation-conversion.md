# Convert the Company File eval to production grade

This document maps the current Company File eval to [rag-evaluation-playbook.md](rag-evaluation-playbook.md). It starts from the files that already score answers in this repository. It does not change that code.

The current gate asks 55 golden questions about Microsoft. It compares five averages with `apps/evals/baseline.json`. The job fails when any average drops by more than 0.02. Production grade for this product means a per-question baseline, separate checks for each answer path, and a pass-to-fail gate.

## 1. What Company File already scores

Company File answers one question about one public company. The answer path has five routes. The router picks `figure`, `html`, `pdf`, `graph`, or `refuse`.

A figure answer reads the fact table. An HTML or PDF answer searches passages. A graph answer walks one shared name. A refuse answer returns one fixed sentence.

The golden set is `apps/evals/golden/questions.jsonl`. It holds 55 questions. Each line has an `id`, a `question`, and a `route`. A figure line has a `tag`. An HTML or PDF line has a `form` and a `location`.

A refuse line has no expected value. A graph line has no location field.

The routes in that file are:

- 13 figure questions
- 16 HTML questions
- 12 PDF questions
- 11 refuse questions
- 3 graph questions

The HTML ground truth is one location. Item 1A has 8 questions. Item 1 has 4. Item 7 has 4. Every PDF question expects form `ARS` and location `3`.

No question stores a company id, a canary flag, or a reference answer. The questions do not name Microsoft. `eval.yml` still sets `COMPANY_ID` to `microsoft`.

The command is `apps/evals/score_answers.py`. It posts each question to `POST /api/v1/companies/microsoft/questions`. It sends `x-eval-token` so the hourly cap does not apply. The response holds `answer`, `route`, and `citations`. A citation holds the file type, the form, the filing date, the location, and a quote.

A passage hit means the citation form and location match the golden line. Top K is 5, because `PASSAGE_LIMIT` is 5. The printed HTML top-5 count and the PDF top-5 count are Hit@5. The gated `recall` score is that same Hit@5 share over the 28 HTML and PDF questions.

`precision` is the share of returned citations whose form and location match. One golden location and five citations cap that score near 0.200. The scores page already explains that ceiling. `citationAccuracy` is Hit@1. The first citation must match.

A figure hit means the route is `figure` and the stored value appears in the answer. A figure question on the wrong route is a figure miss. Graph scoring is a print only. A graph hit means the top 5 citations contain both `Item 1` and `Item 1A`. That check also runs on the glossy graph question. The three graph questions are absent from the five gated scores.

A refuse hit needs route `refuse`, the sentence "The stored files do not contain the answer.", and no citations. The scores page records 4 refuse hits of 11. Route hits, median latency, and tokens are printed. Tokens are always 0. The answer path does not return a token count.

The answer model writes one sentence after the tool result. `finishAnswer` keeps the draft when the model drops a stored figure value. An HTML or PDF sentence is not checked against the citation quotes. [architecture.md](architecture.md) section 8.7 says this eval uses no judge. The product claim is a cited answer a person can check against the filing.

`baseline.json` holds only the five averages. The saved recall is 0.679. The saved citation accuracy is 0.393. The scores page publishes recall 0.893 and citation accuracy 0.75. The gate can pass a drop from the published check when the result still sits within 0.02 of the older baseline.

`score_financebench.py` asks 36 FinanceBench questions about 7 stored companies. It prints a hit share and a refuse count. A miss does not fail the job. Those questions name a year. This app stores the latest report.

`eval.yml` deploys `company-file-pr-<number>-api` on a pull request that touches the score paths. `preview.py` strips ingest, the daily check, and the ingest Workflow from that Worker. The preview reads the staging D1 database and the staging Vectorize index. The job always deploys that preview, even when only `apps/evals` changed. A change to `eval.yml` itself does not start the job.

A SQL change skips the score and leaves the job green. An ingest change deploys the API preview. The preview does not rebuild chunks or vectors. The job writes no `report.json`. It posts no pull request comment. It has no manual run against staging.

The API stores no question trace. The scores page reads a saved object in `published-scores.ts`. That object is not written by the eval command.

## 2. What production grade means here

The playbook asks for regression detection. A later run must show which question broke. Company File already has the right hit tests for its own contract. The conversion keeps those tests and changes how the gate uses them.

Score each answer path on its own.

- The route check asks whether the question took the expected path. The product spec already requires this count. The current gate prints it and does not fail on it.
- The figure check asks whether the stored value is in the answer. This check stays exact. A judge does not score a dollar amount.
- The HTML and PDF check asks whether the golden location is in the top 5. It also asks whether the first citation names that location. Form and location stay the hit test. More than one chunk can share Item 1A or one PDF page.
- The graph check asks whether the start location and the hopped location are both in the returned citations. The golden graph lines need those locations first.
- The refuse check asks whether the app returned the refuse sentence and no citations. This is the abstention check.
- The sentence check asks whether a number in the HTML, PDF, or graph answer appears in a citation quote. This check stays exact. Add a judge only when a printed run shows that the sentence adds a claim the quotes do not support.

The playbook retrieval metrics still apply to HTML, PDF, and the graph start. Recall@5 is 1 when the golden location is in the top 5. Hit@1 is the current citation accuracy. MRR uses the rank of the first matching location. Precision stays a report metric, because its ceiling is near 0.200.

The route is the slice. The scores page already groups questions by path. Those groups are a dollar amount, a yearly form, a printed report, no answer in the files, and a link between two sections.

Report each path on its own. A gain on figure questions cannot hide a loss on refuse questions.

A canary is a must-pass question. Mark the 11 refuse questions as canaries. Mark the three example questions from the product spec as canaries: last year revenue, Item 1A risks, and the glossy report. A canary that passed on the baseline and fails on the pull request blocks the merge.

## 3. Gaps in the current check

These gaps are in this repository.

- The gate reads five averages. It does not save one row per question. A gain on one question can cancel a loss on another question.
- Route hits and graph hits are printed. They do not fail the job.
- The baseline averages are older than the scores page.
- Every PDF line expects page 3. That ground truth is too narrow for a retrieval gate.
- The graph print looks for Item 1 and Item 1A on every graph question, including the glossy link question.
- The golden file scores one company. The product spec asks for lines across the ready companies.
- No repeat run has measured how often a question flips when the code is unchanged.
- The pull request job does not print a per-question diff.
- The token print is 0.
- A SQL pull request skips the score and stays green. Nothing scores staging after that merge.
- An ingest pull request does not rebuild the stored chunks. The score cannot see a parser change.
- The API stores no question trace for a later review.

## 4. Keep these parts

Keep `score_answers.py`, `score_financebench.py`, `preview.py`, and `closed_sets.py` in `apps/evals`.

Keep the preview API, the eval token, and the staging indexes. Keep the 55 Microsoft questions as the first pull request set. Keep form and location as the passage hit test.

Keep the exact checks. A figure value comes from the fact table. A refuse answer is one fixed sentence. Citation accuracy checks the first location. Do not replace those checks with a judge.

Keep FinanceBench as a printed note. Do not add it to the merge gate while the questions name a year that the store does not hold.

Keep the latency print. Add the token count when the answer path can report it.

Keep the 0.02 average gate until the repeat runs in Stage 4 finish. The new flip report can run beside it.

Keep the current schema rule. A SQL pull request cannot score against the staging database. Score that change after the merge.

## 5. What the command must save

`score_answers.py` writes `apps/evals/report.json` on every run. The file holds the averages, the version fields, and one row per question id.

The version fields are the golden-set hash, `ANSWER_MODEL_ID`, `EMBEDDING_MODEL_ID`, `RERANK_MODEL_ID`, and the company id. Refuse the comparison when any of those values differs from the baseline.

Each question row holds:

- `id`
- `route`
- `locations`
- `answer`
- `routePass`
- `pathPass`
- `recallAt5`
- `hitAt1`
- `mrr`

`pathPass` is the pass for that route. A figure pass needs the stored value in the answer. An HTML or PDF pass needs the golden location in the top 5. A graph pass needs both required locations. A refuse pass needs the refuse sentence and no citations.

`baseline.json` grows from five averages to the same shape as `report.json`. Keep the five averages so the scores page can still read them. Refresh the baseline from a staging run before the new gate starts. Do not save a pull request run as the baseline.

Match rows by question id. Record pass to pass, fail to pass, pass to fail, and fail to fail. Print each pass-to-fail row. Include the question, the returned locations, the answer, and the fail reason. A fail-to-fail row does not fail the job.

## 6. Pass rules for each path

A route pass means the returned route matches the golden route. A route pass-to-fail fails the job.

A figure pass means the stored value is in the answer. A figure pass-to-fail fails the job.

An HTML or PDF pass means the golden location is in the top 5. A retrieval pass-to-fail fails the job.

A graph pass means both required locations are present. A graph pass-to-fail fails the job.

A refuse pass means the refuse sentence and no citations. Every refuse question is a canary. A canary pass-to-fail fails the job.

A sentence pass means every number in the answer appears in a citation quote, or the answer is the refuse sentence. Measure how often this check flips on an unchanged staging run. A single sentence flip is a warning until that measurement exists. After the measurement, fail the job when the net sentence loss is larger than the measured flip count.

Keep precision, latency, and the FinanceBench share in the report. Do not fail the merge on those three prints.

## 7. Golden-set repairs

A person checks the 12 PDF lines against the stored Microsoft ARS. Page 3 stays only when that page holds the answer. The agent updates the location. The agent does not invent a page.

A person writes the start location and the hopped location for each graph line. On Microsoft, the stored Item 1 names do not match an Item 1A name or an ARS name. Those three graph lines have an empty hop. An empty hop passes when the answer is the refuse sentence.

Add `companyId` when the set grows past Microsoft. Until then the command can keep `COMPANY_ID=microsoft`.

Write each new line before a search change. The product spec already requires that order.

The broader set is more ready companies, plus paraphrases the current 55 lines do not hold. Score that broader set after a merge, or on a nightly run.

## 8. Target pull request workflow

Start from the current `.github/workflows/eval.yml`. Keep `preview.py`, the secret check, the preview deploy, the health wait, `score_answers.py`, `score_financebench.py`, and the delete job.

Change these behaviors:

- Start the job when `eval.yml` itself changes.
- Deploy a preview only when `apps/api`, `packages/domain`, or `packages/db` changed.
- When only `apps/evals` or `eval.yml` changed, score the staging API.
- When `apps/ingest` changed, print that the stored chunks did not change.
- Keep the SQL skip. Score staging after that merge.
- Write `report.json`, keep it as an artifact, and comment the pull request.
- Add a manual run that scores staging.

```yaml
name: Eval

on:
  pull_request:
    types:
      - opened
      - synchronize
      - reopened
      - closed
    paths:
      - 'apps/api/**'
      - 'apps/ingest/**'
      - 'packages/domain/**'
      - 'packages/db/**'
      - 'apps/evals/**'
      - 'infra/migrations/**'
      - '.github/workflows/eval.yml'
  workflow_dispatch:

env:
  CF_SEND_TELEMETRY: "false"

permissions:
  contents: read
  pull-requests: write

jobs:
  changes:
    if: github.event.action != 'closed'
    runs-on: ubuntu-latest
    name: Detect score paths
    outputs:
      preview: ${{ steps.gate.outputs.preview }}
      migrations: ${{ steps.gate.outputs.migrations }}
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - name: Decide whether to deploy a preview
        id: gate
        run: |
          if [ "${{ github.event_name }}" = "workflow_dispatch" ]; then
            echo "preview=false" >> "$GITHUB_OUTPUT"
            echo "migrations=false" >> "$GITHUB_OUTPUT"
            exit 0
          fi
          files=$(git diff --name-only "${{ github.event.pull_request.base.sha }}" HEAD)
          echo "$files"
          preview=false
          if echo "$files" | grep -qE '^(apps/api/|packages/domain/|packages/db/)'; then
            preview=true
          fi
          echo "preview=${preview}" >> "$GITHUB_OUTPUT"
          if echo "$files" | grep -qE '^infra/migrations/.*\.sql$'; then
            echo "migrations=true" >> "$GITHUB_OUTPUT"
          else
            echo "migrations=false" >> "$GITHUB_OUTPUT"
          fi
          if echo "$files" | grep -qE '^apps/ingest/'; then
            echo "An ingest change does not rebuild the stored chunks. This score reads the staging indexes."
          fi

  schema:
    needs: [changes]
    if: github.event.action != 'closed' && needs.changes.outputs.migrations == 'true'
    runs-on: ubuntu-latest
    name: Score after the merge
    steps:
      - name: Skip the preview
        run: echo "A SQL change is scored after the merge. The preview reads the staging database."

  preview:
    needs: [changes]
    if: github.event.action != 'closed' && github.event_name == 'pull_request' && needs.changes.outputs.preview == 'true' && needs.changes.outputs.migrations != 'true'
    runs-on: ubuntu-latest
    name: Upload the API preview
    outputs:
      origin: ${{ steps.preview.outputs.origin }}
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: pnpm
      - uses: astral-sh/setup-uv@v5
        with:
          python-version: '3.12'
      - run: pnpm install --frozen-lockfile
      - name: Build the API and its packages
        run: pnpm turbo run build --filter=api...
      - name: Require the preview secrets
        env:
          EVAL_TOKEN: ${{ secrets.EVAL_TOKEN }}
          OPENROUTER_API_KEY: ${{ secrets.OPENROUTER_API_KEY }}
        run: |
          missing=""
          if [ -z "$EVAL_TOKEN" ]; then
            missing="EVAL_TOKEN"
          fi
          if [ -z "$OPENROUTER_API_KEY" ]; then
            if [ -n "$missing" ]; then
              missing="$missing OPENROUTER_API_KEY"
            else
              missing="OPENROUTER_API_KEY"
            fi
          fi
          if [ -n "$missing" ]; then
            echo "Set these GitHub Actions secrets: $missing"
            echo "The preview Worker does not copy secrets from the staging Worker."
            exit 1
          fi
      - name: Deploy the pull request API
        id: preview
        working-directory: apps/api
        env:
          CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_API_TOKEN }}
          CLOUDFLARE_ACCOUNT_ID: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}
          EVAL_TOKEN: ${{ secrets.EVAL_TOKEN }}
          OPENROUTER_API_KEY: ${{ secrets.OPENROUTER_API_KEY }}
        run: |
          worker_name=$(python3 ../evals/preview.py worker "${{ github.event.pull_request.number }}")
          if [ "${#worker_name}" -gt 63 ]; then
            echo "The preview name is longer than 63 characters."
            exit 1
          fi
          python3 ../evals/preview.py prepare "${{ github.event.pull_request.number }}" cloudflare.config.ts
          jq -n \
            --arg eval "$EVAL_TOKEN" \
            --arg openrouter "$OPENROUTER_API_KEY" \
            '{EVAL_TOKEN:$eval, OPENROUTER_API_KEY:$openrouter}' \
            > "$RUNNER_TEMP/api-secrets.json"
          attempt=1
          while [ "$attempt" -le 3 ]; do
            if pnpm exec cf deploy --force --message "${{ github.sha }}" --secrets-file "$RUNNER_TEMP/api-secrets.json"; then
              break
            fi
            if [ "$attempt" -eq 3 ]; then
              rm -f "$RUNNER_TEMP/api-secrets.json"
              exit 1
            fi
            sleep 15
            attempt=$((attempt + 1))
          done
          rm -f "$RUNNER_TEMP/api-secrets.json"
          origin=$(python3 ../evals/preview.py origin "${{ github.event.pull_request.number }}")
          echo "origin=$origin" >> "$GITHUB_OUTPUT"
      - name: Wait for the preview
        run: |
          origin="${{ steps.preview.outputs.origin }}"
          attempt=1
          while [ "$attempt" -le 6 ]; do
            if curl -fsS "${origin}/health"; then
              exit 0
            fi
            sleep 10
            attempt=$((attempt + 1))
          done
          echo "The preview did not answer at ${origin}/health."
          exit 1

  score:
    needs: [changes, preview]
    if: |
      always() &&
      needs.changes.result == 'success' &&
      needs.changes.outputs.migrations != 'true' &&
      (needs.preview.result == 'success' || needs.preview.result == 'skipped')
    runs-on: ubuntu-latest
    timeout-minutes: 60
    name: Score answers
    steps:
      - uses: actions/checkout@v4
      - uses: astral-sh/setup-uv@v5
        with:
          python-version: '3.12'
      - name: Choose the API
        env:
          PREVIEW_ORIGIN: ${{ needs.preview.outputs.origin }}
        run: |
          if [ -n "$PREVIEW_ORIGIN" ]; then
            echo "Scoring ${PREVIEW_ORIGIN}."
          else
            echo "Scoring the staging API."
          fi
      - name: Score the golden questions
        working-directory: apps/evals
        env:
          API_ORIGIN: ${{ needs.preview.outputs.origin || 'https://company-file-staging-api.ese-erigha.workers.dev' }}
          COMPANY_ID: microsoft
          EVAL_TOKEN: ${{ secrets.EVAL_TOKEN }}
          VIRTUAL_ENV: ${{ github.workspace }}/apps/evals/.venv
        run: uv run python score_answers.py
      - name: Print the FinanceBench share
        working-directory: apps/evals
        env:
          API_ORIGIN: ${{ needs.preview.outputs.origin || 'https://company-file-staging-api.ese-erigha.workers.dev' }}
          EVAL_TOKEN: ${{ secrets.EVAL_TOKEN }}
          VIRTUAL_ENV: ${{ github.workspace }}/apps/evals/.venv
        run: uv run python score_financebench.py
      - name: Keep the eval report
        if: always()
        uses: actions/upload-artifact@v4
        with:
          name: eval-report
          path: apps/evals/report.json
          if-no-files-found: ignore
      - name: Comment the pull request
        if: github.event_name == 'pull_request' && hashFiles('apps/evals/report.json') != ''
        env:
          GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}
        run: |
          python3 - <<'PY'
          import json
          from pathlib import Path
          report = json.loads(Path("apps/evals/report.json").read_text(encoding="utf-8"))
          scores = report.get("scores", {})
          flips = report.get("passToFail", [])
          lines = ["Eval scores for this pull request:", ""]
          for name in (
              "routeAccuracy",
              "figureAccuracy",
              "recall",
              "citationAccuracy",
              "graphAccuracy",
              "refusalAccuracy",
          ):
              lines.append(f"- {name}: {scores.get(name)}")
          lines.append("")
          lines.append(f"Pass-to-fail count: {len(flips)}")
          for row in flips:
              lines.append(f"- {row.get('id')}: {row.get('reason')}")
          Path("/tmp/eval-comment.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
          PY
          gh pr comment "${{ github.event.pull_request.number }}" --body-file /tmp/eval-comment.md

  delete-preview:
    if: github.event.action == 'closed'
    runs-on: ubuntu-latest
    name: Delete the pull request API
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: pnpm
      - run: pnpm install --frozen-lockfile
      - name: Delete the preview Worker
        env:
          CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_API_TOKEN }}
          CLOUDFLARE_ACCOUNT_ID: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}
        run: |
          worker_name=$(python3 apps/evals/preview.py worker "${{ github.event.pull_request.number }}")
          if output=$(pnpm --dir apps/api exec cf workers delete "$worker_name" --force 2>&1); then
            printf '%s\n' "$output"
            exit 0
          fi
          printf '%s\n' "$output"
          printf '%s\n' "$output" | grep -qi "not found"
```

The preview still reads the staging database. Do not apply a SQL file in this job. Do not deploy the web Worker or the admin Worker. Do not rebuild the ingest container in the pull request job.

`deploy-staging-api.yml`, `deploy-web.yml`, and `deploy-admin.yml` stay as they are. A screen change does not start the golden questions.

## 9. Score staging after a merge

A SQL change, and any merge that changes the answer path, needs a staging score after `deploy-staging-api.yml` finishes. Add this workflow after the pull request report works.

```yaml
name: Eval staging

on:
  workflow_run:
    workflows:
      - Deploy Staging
    types:
      - completed
  workflow_dispatch:

env:
  CF_SEND_TELEMETRY: "false"

jobs:
  score:
    if: github.event_name == 'workflow_dispatch' || github.event.workflow_run.conclusion == 'success'
    runs-on: ubuntu-latest
    timeout-minutes: 60
    name: Score the staging API
    steps:
      - uses: actions/checkout@v4
        with:
          ref: develop
      - uses: astral-sh/setup-uv@v5
        with:
          python-version: '3.12'
      - name: Score the golden questions
        working-directory: apps/evals
        env:
          API_ORIGIN: https://company-file-staging-api.ese-erigha.workers.dev
          COMPANY_ID: microsoft
          EVAL_TOKEN: ${{ secrets.EVAL_TOKEN }}
          VIRTUAL_ENV: ${{ github.workspace }}/apps/evals/.venv
        run: uv run python score_answers.py
      - name: Print the FinanceBench share
        working-directory: apps/evals
        env:
          API_ORIGIN: https://company-file-staging-api.ese-erigha.workers.dev
          EVAL_TOKEN: ${{ secrets.EVAL_TOKEN }}
          VIRTUAL_ENV: ${{ github.workspace }}/apps/evals/.venv
        run: uv run python score_financebench.py
      - name: Keep the staging report
        if: always()
        uses: actions/upload-artifact@v4
        with:
          name: eval-staging-report
          path: apps/evals/report.json
          if-no-files-found: ignore
```

A person copies the staging `report.json` into `baseline.json` after an accepted merge. Commit that file in a pull request. Do not let the workflow push to `develop`.

## 10. Broader staging run

After the Microsoft flip gate works, add a nightly score of the broader company set. The command reads `companyId` from each golden line. Until those lines exist, the nightly run scores the same 55 Microsoft questions and prints that limit.

```yaml
name: Eval nightly

on:
  schedule:
    - cron: "0 12 * * *"
  workflow_dispatch:

env:
  CF_SEND_TELEMETRY: "false"

jobs:
  score:
    runs-on: ubuntu-latest
    timeout-minutes: 90
    name: Score the broader set
    steps:
      - uses: actions/checkout@v4
        with:
          ref: develop
      - uses: astral-sh/setup-uv@v5
        with:
          python-version: '3.12'
      - name: Score every golden company
        working-directory: apps/evals
        env:
          API_ORIGIN: https://company-file-staging-api.ese-erigha.workers.dev
          EVAL_TOKEN: ${{ secrets.EVAL_TOKEN }}
          EVAL_SET: all
          VIRTUAL_ENV: ${{ github.workspace }}/apps/evals/.venv
        run: uv run python score_answers.py
      - name: Keep the nightly report
        if: always()
        uses: actions/upload-artifact@v4
        with:
          name: eval-nightly-report
          path: apps/evals/report.json
          if-no-files-found: ignore
```

On that broader run, compare each question with its baseline row. Flag a drift only when the paired drop is larger than the measured noise. A person enables the schedule after the first manual nightly run is readable.

## 11. Measure noise with the current command

Do not pick a new fail line from a guess. Run the README command against staging 5 to 10 times on the same `develop` commit.

```bash
API_ORIGIN=https://company-file-staging-api.ese-erigha.workers.dev \
COMPANY_ID=microsoft \
EVAL_TOKEN="$EVAL_TOKEN" \
pnpm --filter evals eval
```

Save each `report.json`. Record the minimum, the maximum, and how often each question flips. A route, figure, or retrieval flip on an unchanged index means that path is not stable. Fix that path before a tight gate.

The answer model uses temperature 0. Repeat the runs anyway. A sentence can still change when the code does not change.

## 12. How we proceed

Do one stage at a time. Do not start the next stage until the current stage is done. Section 15 names the owner, the work, and the pull request for each stage.

Start with Stage 1. That stage writes the per-question report and keeps the current 0.02 average gate.

## 13. What a finished conversion contains

The pull request job still asks the Microsoft questions. It deploys a preview only when the API path changed. The baseline is one row per question, plus the version fields. The job fails when a route, figure, retrieval, graph, or canary question moves from pass to fail. The log shows each flipped question.

The staging workflow scores `develop` after a merge. The scores page can keep the averages. A confirmed production failure becomes a new golden question. An ingest change is scored only after a fixture company is rebuilt.

A passing check means the new code did not break a known golden question. It does not prove that every live question is answered well.

## 14. Docs that change with the code

Update these files in the same pull request as the stage that makes them false.

- [architecture.md](architecture.md) section 9. The golden fields and the command path must match the code. Leave section 8.7 in place until a printed gap requires a judge.
- [prd.md](prd.md) section 8. The printed counts must name the per-question gate.
- [delivery.md](delivery.md) stage 16. The eval job description must name the flip gate.
- The README scores section. The reprint command and the fail rule must match the new gate.
- `apps/api/src/domain/evals/published-scores.ts`. The saved counts must match the refreshed baseline.

Do not copy this conversion into `.cursor/rules/company-file.mdc`. That rule stays the standing order. This file is the conversion map.

## 15. Stages and who does the work

Each stage names the owner. The agent writes the code, runs the staging score, and reads the stored filings. A person is required only when a live answer must be judged wrong before it joins the golden set. Do not start the next stage until the current stage is done.

A code or golden-set change needs a pull request into `develop`. A staging run does not.

The earlier plan waited for a person to run staging, label a page, and accept a fail line. Those waits are not required. The agent can read the stored chunk text and the stored entity names. The agent can run the same staging command more than once. The fail line comes from that measurement. Five staging runs on 22 December 2026 showed no score spread and no question flip. A pass-to-fail on that stable check can fail the job.

### Stage 1. Per-question report

Owner: the agent, then a person.

- Change `score_answers.py` so it writes `report.json` with one row per question.
- Save the version fields.
- Define a pass for route, figure, HTML, PDF, graph, and refuse.
- Print each pass-to-fail row.
- Keep the current 0.02 average gate. The new report runs beside it.
- A person runs the README command against staging, or approves that run.
- Refresh `baseline.json` from that staging report. The current averages are older than the scores page.

A person reviews the pull request. A harness change runs the 55 questions against staging. A docs-only change does not.

Pull request: yes. The report format, the pass rules, and the refreshed baseline are repository changes. The staging run itself is not a pull request.

### Stage 2. Golden-set repairs

Owner: a person, then the agent.

- A person checks the 12 PDF lines and writes the correct Microsoft page.
- A person writes the start location and the hopped location for each graph line.
- The agent updates those locations. The agent does not invent a page.
- The agent marks the 11 refuse questions as canaries.
- The agent marks the revenue, risk, and glossy example questions as canaries.

Pull request: yes. The golden-set locations and the canary marks are repository changes. The page check is human input, not a pull request.

### Stage 3. Pull request report

Owner: the agent.

- Update `eval.yml` to the workflow in section 8.
- Deploy a preview only when the API path changed.
- Comment the pull request with the averages and the pass-to-fail rows.
- Keep the 0.02 average gate until Stage 5.
- A person reviews the first pull request that uses the new workflow.

Pull request: yes. The workflow change is a code change.

### Stage 4. Repeat the staging command

Owner: the agent.

- Run the README command against staging 5 times on the same `develop` commit.
- Save each `report.json`.
- Record the minimum, the maximum, and the flip count for each question.
- A route, figure, or retrieval flip on that unchanged commit stops the stage. Fix that path before Stage 5.

The five runs on 22 December 2026 kept every average unchanged. No question flipped. The path checks are stable enough for a pass-to-fail gate.

Pull request: no. The repeat runs are staging work. A later fix for an unstable path needs its own pull request.

### Stage 5. Switch the gate

Owner: the agent.

- Change the gate. A route pass-to-fail fails the job. A path pass-to-fail fails the job.
- Keep the five averages in the report. Keep the 0.02 average drop as a second check. Do not use the average as the only gate.
- The sentence fail line waits for Stage 7. The five runs did not score the sentence.

Pull request: yes. The new gate is a code change.

### Stage 6. Staging score after a merge

Owner: the agent, then a person.

- The agent adds the workflow in section 9.
- The workflow scores staging after `Deploy Staging` succeeds.
- A person reads the first staging report.
- A person refreshes `baseline.json` from that accepted staging report.

Pull request: yes, for the workflow and for the baseline refresh. The staging run itself is not a pull request.

### Stage 7. Token count and the sentence number check

Owner: the agent.

- When the eval token matches, return the token counts from the answer call.
- Print the token count of a successful answer. Stop printing 0.
- Add the exact sentence check. Every number in an HTML, PDF, or graph answer must appear in a citation quote.
- A person reads the sentence-check result on the next pull request.

Pull request: yes. The token count and the sentence check are code changes.

### Stage 8. Broader company set

Owner: a person, then the agent.

- The agent adds `companyId` to the golden lines.
- A person writes questions for other ready companies, with the ground truth for each line.
- The agent adds those lines. Write them before a search change.
- The agent adds the nightly workflow in section 10.
- A person enables the nightly schedule and reads the first nightly report.

Pull request: yes, for `companyId`, the nightly workflow, and each batch of labeled questions. Enabling the schedule is not a pull request. Labeling a question is human input.

### Stage 9. Trace and review

Owner: a person, then the agent.

- The agent stores the question, the route, the citation locations, the answer, the latency, and the token counts.
- Logs omit the visitor IP and the secrets.
- A person confirms that an answer is wrong.
- A person writes the ground truth for that question.
- The agent adds the sanitized question to the golden set and marks it as a canary.
- Do not add a live question until the person has labeled it.

Pull request: yes, for the trace store, and for each confirmed failure that joins the golden set. The review itself is not a pull request.

### Stage 10. Ingest scoring

Owner: a person, then the agent.

- A person decides whether an ingest pull request must rebuild one fixture company in CI.
- If the answer is yes, the agent adds that rebuild path and scores the golden questions after it.
- If the answer is no, those pull requests stay unscored for chunking and embedding. The job log keeps that limit.

Pull request: yes, only if the decision is to rebuild a fixture company in CI. The decision itself is not a pull request.
