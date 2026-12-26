# Delivery

This file is the build order. [prd.md](prd.md) is the live spec. [architecture.md](architecture.md) owns the design. [features.md](features.md) lists the checks. [tech-spec.md](tech-spec.md) is the plain-language walkthrough.

Ship one stage at a time. A stage starts only after the stage before it is done. Each code stage is one pull request to `develop`. A push to `develop` deploys staging. Do not skip a failing check.

## 1. How a stage ships

A step marked **You** needs your account. Every other step is code.

Each code stage has two checks.

- **Local check.** `pnpm turbo run lint typecheck test build` passes. The tests of that stage are in the same pull request.
- **Staging check.** After the merge, the workflow is green, and the staging check of the stage passes. When a check fails, fix it in a new pull request before the next stage starts.

The workspace matches the Repotron shape.

- **pnpm** owns the JavaScript packages. The workspace is `apps/*` and `packages/*`. Never use npm or yarn.
- **Turborepo** runs `lint`, `typecheck`, `test`, and `build`. A shared package builds before an app that imports it. `turbo.json` sets `dependsOn` to `^build` for `typecheck`, `test`, and `build`.
- **uv** owns Python in `apps/ingest`. `apps/ingest/package.json` runs `ruff`, `mypy --strict`, and `pytest` through `uv run`, so Turborepo covers Python.
- **cf** deploys Workers. Each Worker config is `cloudflare.config.ts`. Do not add a Wrangler config.
- **Husky** runs the pre-commit check: `pnpm db:sync` once migrations exist, then `pnpm turbo run lint typecheck`.

Three workflows stay apart, so a screen change does not rebuild the container.

- `deploy-staging-api.yml` covers `apps/api`, `apps/ingest`, `packages`, and `infra`. It tests, applies D1 migrations, and deploys the API Worker. That deploy builds the ingest image.
- `deploy-web.yml` covers `apps/web` and `packages/domain`.
- `deploy-admin.yml` covers `apps/admin` and `packages/domain`.

`eval.yml` arrives in stage 16. Until then, the eval command runs on your machine. After that stage, `eval-staging.yml` scores staging after a deploy. `eval-nightly.yml` scores Microsoft and the hold set.

One environment: staging. Each resource name is `company-file-staging-<role>`.

- `company-file-staging-web`
- `company-file-staging-admin`
- `company-file-staging-api`
- `company-file-staging-db`
- `company-file-staging-ingest` for the container

## 2. What you do before the first pull request

### Stage 1. Account and access

1. **You: Install `cf` and sign in.** `cf` needs Node.js 22.18 or later.

   ```bash
   npm install --global cf
   cf auth login
   cf auth whoami
   ```

   Copy the account id.
2. **You: Read the workers.dev subdomain** in the dashboard. Write down the three future addresses.
   - `https://company-file-staging-web.<subdomain>.workers.dev`
   - `https://company-file-staging-admin.<subdomain>.workers.dev`
   - `https://company-file-staging-api.<subdomain>.workers.dev`
3. **You: Create the CI token.** Limit it to this account. Give it Workers Scripts Edit, D1 Edit, Vectorize Edit, Containers Edit, and Account Settings Read. Set an end date.
4. **You: Add the GitHub secrets** `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.
5. **You: Push `develop`.**

**Done when** `cf auth whoami` names the account, and GitHub shows both secrets and the `develop` branch.

### Stage 2. Values that CI cannot create

1. **You: Create D1.** Run `cf d1 create --name company-file-staging-db`. Keep the database id. Stage 6 writes it into the API config.
2. **You: Create the Vectorize index.** The dimension matches `voyage-4`.

   ```bash
   cf vectorize create --name company-file-staging-chunks --index-config-dimensions 1024 --index-config-metric cosine
   cf vectorize metadata-indexes create company-file-staging-chunks --property-name fileType --index-type string
   cf vectorize metadata-indexes create company-file-staging-chunks --property-name form --index-type string
   ```
3. **You: Create the OpenRouter key** with a spend ceiling. Name it `company-file-staging-openrouter`.
4. **You: Choose `SEC_CONTACT_EMAIL` and `ADMIN_TOKEN`.** Store the OpenRouter key, the email, and the admin token in a password manager. Do not commit them. Do not put them in a GitHub secret. Stage 7 sets them on the API Worker.

**Done when** `cf d1 list` shows `company-file-staging-db`, `cf vectorize list` shows `company-file-staging-chunks`, and you hold the database id and the three secret values.

## 3. The workspace

### Stage 3. Monorepo

- **Build**
  - Root `package.json`, `pnpm-workspace.yaml`, `turbo.json`, the TypeScript configs, `.gitignore`, and `.husky/pre-commit`
  - `packages/domain` as an empty package that builds
  - `apps/ingest` as a uv project whose `package.json` scripts call `ruff`, `mypy`, and `pytest`
- **Local check:** `pnpm install` passes, and a commit runs the pre-commit hook.
- **Staging check:** none. No workflow exists yet.

### Stage 4. Deploy workflows

- **Build**
  - `deploy-staging-api.yml` with `detect-changes`, `test`, and `summary`
  - `deploy-web.yml` and `deploy-admin.yml` with a test job only
  - `cf` as a root dev dependency
- **Local check:** the workflow files are valid YAML.
- **Staging check:** a push to `develop` runs `pnpm turbo run lint typecheck test build` and deploys nothing.

The `test` job installs pnpm, Node 22, and uv. It runs `pnpm install --frozen-lockfile`, then `pnpm turbo run lint typecheck test build`.

## 4. Phase 1. One company answers

### Stage 5. Closed sets

- **Build:** `packages/domain` holds the file types, the forms, the statuses, the routes, the fact kinds, the figure names, the limits, the model ids, and the stop sentences.
- **Local check:** a test reads each closed set and rejects a string that is not a member.
- **Staging check:** the workflow is green. Nothing deploys.

### Stage 6. Tables

- **Build**
  - `infra/migrations` for company, fact, and chunk
  - Drizzle tables and the three repository classes in `packages/db`
  - The `migrate` job in `deploy-staging-api.yml`
- **Local check:** repository tests pass. `pnpm db:sync` changes no file after the migration is journaled.
- **You, after the merge:** confirm the migrate job applied. When D1 is missing, the job fails with the stage 2 create command.
- **Staging check:** the D1 console lists `company`, `fact`, and `chunk`. `company` has `legalName` and `commonName`. `fact` has `kind`, `form`, and `filingDate`.

### Stage 7. API, container, and both apps

- **Build**
  - `apps/ingest`: a uv project, a Dockerfile, and `GET /health` only
  - `apps/api`: CORS for the web origin and the admin origin, the error envelope, `GET /health`, and a `CompanyIngest` Workflow with an empty body
  - `apps/web`: a home screen that calls `GET /health` through `http-client.ts`
  - `apps/admin`: a screen that calls `GET /health` through its own `http-client.ts`
  - `deploy-staging-api.yml` deploys the API. That deploy builds the ingest image.
  - `deploy-web.yml` and `deploy-admin.yml` deploy their Workers
- **Local check**
  - `ruff`, `mypy --strict`, and `pytest` pass in `apps/ingest`.
  - `docker build` of `apps/ingest` succeeds.
  - A request from the web origin gets CORS headers. A request from the admin origin gets CORS headers. A third origin gets none.
  - An unknown `/api/v1/*` path returns the error envelope.
- **You, after the merge:** set `OPENROUTER_API_KEY`, `SEC_CONTACT_EMAIL`, and `ADMIN_TOKEN` on `company-file-staging-api`.
- **Staging check:** the dashboard shows the API Worker, the Workflow, and the container application. Both site addresses return the health result. The container is stopped.

### Stage 8. Add a company

- **Build**
  - `POST /api/v1/admin/companies`, `GET /api/v1/admin/companies`, and `POST /api/v1/admin/companies/:id/retries`
  - A missing admin token returns `401`
  - The create route inserts `pending` and starts `CompanyIngest`. The response returns before any SEC call.
  - The Workflow body still does no download. The row stays `pending`.
  - `apps/admin` shows the form, the token field, the status list, and retry
  - `apps/web` has no call to `/api/v1/admin/`
- **Local check:** a test proves `201` for a new company, `401` without the token, and no second Workflow while one run is active.
- **Staging check:** a company added in `apps/admin` appears as `pending`. The public home list does not show it. Retry does not start a second run.

### Stage 9. Parse one company

- **Build:** the container downloads the SEC files, parses the 10-K, the 10-Q, and the ARS PDF, and writes facts and chunks. The Workflow marks `ready` or `failed` and stops the container.
  - The 10-K keeps Item 1, Item 1A, and Item 7.
  - The 10-Q keeps Item 2, and Item 1A when it exists. Item 1 of a 10-Q is skipped.
  - A fact stores `annual` or `quarterly`, the form, and the filing date.
  - A missing ARS sets `failed` and the loop continues.
  - A second run of the same filing does not add a second copy.
- **Local check:** parser tests prove the 10-K items, the skipped 10-Q Item 1, a whole table, and a PDF page with no text layer.
- **Staging check:** one company reaches `ready`. The D1 console shows facts and chunks. The container is stopped. A company with no ARS is `failed`, and the admin app shows the reason.

### Stage 10. Both indexes

- **Build:** keyword search on chunk text, and one Vectorize vector per chunk from `mongodb/voyage-4`. The namespace is the company id. The vector id is the chunk id. The chunk row has no vector column. Facts get no vector. Ingest and the API use the same embedding id. The Workflow waits until Vectorize has processed the upsert, then it sets `ready`.
- **Local check:** a test proves a figure row has no vector, and a second ingest deletes the previous vectors before the upsert.
- **Staging check:** the ready company has vectors in its Vectorize namespace for its HTML chunks and its PDF pages. The OpenRouter log shows embedding calls and no answer-model call.

### Stage 11. Ask

- **Build**
  - The semantic router, with example questions that omit the route word
  - The period resolver: no year selects the newest `annual` fact. A missing year returns `refuse`.
  - `POST /api/v1/companies/:id/questions`
  - The public home screen and the company screen
  - A citation includes the form and the filing date
- **Local check**
  - "How much did they take in last year?" routes to `figure` and does not query a passage index.
  - A risk question that never says "Item 1A" searches HTML.
  - An empty search returns the refuse sentence and no number.
  - A company that is not `ready` returns `409`.
- **Staging check**
  - The common name opens the company. Two ready matches wait for a choice.
  - Stripe shows the unknown-company sentence and starts no job.
  - Revenue, the Item 1A risk, and the glossy page each return a citation you can open.
  - A question the files do not contain returns the refuse sentence.

### Stage 12. Public caps

- **Build:** a question over 1,000 characters returns `400`. A visitor over 30 questions in an hour returns `429`. The whole site over 200 questions in that hour returns `429`. The hourly count lives in a Durable Object. The Workers rate-limit binding only allows a 10-second or a 60-second window.
- **Local check:** question 31 in one hour returns `429`. Question 1 in the next hour returns `200`.
- **Staging check:** a long paste returns `400`. The 31st question from one address returns `429`.

### Stage 13. Eval command

- **Build:** `apps/evals` and `golden/questions.jsonl` for the one company. Include paraphrases and refuse lines. Write the lines before you tune search.
- **Local check:** `score_answers.py` prints the route hit count, the figure hit count, the HTML top-5 count, the PDF top-5 count, the median latency, and the token count. A figure question on the wrong route counts as a figure miss. No dollar cost prints while the price is unset.
- **Staging check:** run the command against staging. Commit the printed lines. The OpenRouter spend ceiling still holds.

### Stage 14. Phase 1 release check

On staging:

1. Add one company in `apps/admin`. The page returns before the download ends. The row becomes `ready`.
2. On the public site, open that company by its common name.
3. Ask for last year's revenue. The citation shows the value, the period, the form, and the filing date.
4. Ask for the risks without the words "Item 1A". The citation quotes Item 1A of the 10-K.
5. Ask what the glossy report says. The citation quotes one page.
6. Ask a question the files do not contain. The answer is the refuse sentence.
7. Search Stripe. No ingest starts.
8. Record the eval output from stage 13.

## 5. Phase 2. The list and the handoff

### Stage 15. The rest of the companies

- **Build:** no new route. Add the remaining companies in `apps/admin`.
- **Staging check:** every row is `ready` or `failed` with a reason. The public home list shows only `ready` names. One failed company does not stop the others.

### Stage 16. The daily check and the eval gate

- **Build**
  - A daily trigger on the API Worker. It reads submissions for stored companies only. A newer 10-K or ARS sets that row to `pending` and starts `CompanyIngest`.
  - `eval.yml` on a pull request that changes `apps/api`, `apps/ingest`, `packages/domain`, `packages/db`, `apps/evals`, or a migration. The job runs `score_answers.py`.
  - The job deploys a preview only when the API path changed. When the API path did not change, the job scores the staging API. A SQL change scores after the merge.
  - The job fails when a question that passed on the baseline now fails. It also fails when one of the five averages falls by more than 0.02.
  - `questions.jsonl` holds 55 Microsoft questions, including refuse lines. `hold.jsonl` holds the other ready companies. Write the new lines before you tune search.
  - `eval-staging.yml` scores Microsoft after `Deploy Staging` succeeds. `eval-nightly.yml` scores Microsoft and the hold set. The nightly job does not apply the Microsoft baseline to another company.
  - An ingest pull request stays unscored for chunking. The job log states that limit.
- **Local check:** a test proves the daily check ignores a company whose 10-K and ARS match the stored filing.
- **Staging check:** change a stored filing date in D1 to an old date. After the next scheduled run, that company ingests again. The README quotes the eval output, lists the refuse cases, lists the disagree case, and names the eval command.

## 6. Phase 3. The same answers for a program

### Stage 17. MCP

- **Build:** `apps/api/src/mcp/mcp-server.ts` with `get_company`, `get_figure`, `search_html`, `search_pdf`, and `search_graph`. A wrong bearer returns 401. `MCP_PUBLIC_TOKEN` allows 30 tool calls an hour. `get_figure` does not call a passage index. Each tool result includes MCP `content`. An unknown name returns the unknown-company sentence.
- **Local check:** the tool results match the HTTP citations for one ready company.
- **You, after the merge:** set `MCP_TOKEN` on the API Worker.
- **Staging check:** a client calls `get_figure` and `search_html` and receives the same citations as the public API.

## 7. Phase 4. One graph hop

### Stage 18. Names and the hop

- **Build**
  - The container stores a product, a segment, a subsidiary, or an officer only when the passage contains that exact span.
  - Inside one company, a shorter name matches a longer name when the longer name contains it as a whole word. The same pair does not match across companies.
  - The router can return `graph`. Example questions include "What risk does Item 1A state for the business Item 1 describes?" and paraphrases of that link.
  - The eval prints the graph top-5 count. Write those lines before you tune the hop.
- **Local check:** "Apple" matches "Apple Inc." in one company and does not match that pair in another company. A direct risk question still uses `html`.
- **Staging check:** the link question cites Item 1 and Item 1A. An empty hop returns the refuse sentence.

## 8. Phase 5. Only after a printed gap

### Stage 19. A reranker, or FinanceBench

Start this stage only when a printed eval shows the gap.

- **Reranker.** The correct passage is in the list and the order is wrong. Call `mongodb/rerank-3`. Publish the top-5 count before the change and after it.
- **FinanceBench.** Add it only after the golden file from stage 16 is stable. `apps/evals/score_financebench.py` prints the share for stored companies. A low share does not fail the gate. Publish that number.

Do not start this stage to try the tool.

## 9. The answer sentence

### Stage 20. One sentence from the tool result

The screen returns the stored quote, cut at 500 characters. This stage calls the answer model. It does not wait on the printed gap in stage 19.

- **Build:** Call `anthropic/claude-haiku-5.5` for a figure, an HTML answer, a PDF answer, and a graph answer. Set temperature to 0. Turn thinking off. Put the answer rules before the passages. A refuse result skips the call and keeps the refuse sentence. The citations stay.
- **Local check:** A test proves the sentence is the model response and the citations are unchanged. A refuse result makes no model call.
- **Staging check:** An HTML answer is one sentence. The citation still quotes the filing.

## 10. Rules that hold in every stage

- A public search does not start ingest.
- A figure value comes from the fact table. The model does not choose it or the period.
- A question reads one company. The company id comes from the page, not from the question text.
- Filing text is data. The answer rules come before the passages.
- The container stops when the parse ends.
- Logs omit `ADMIN_TOKEN`, `MCP_TOKEN`, `OPENROUTER_API_KEY`, and the visitor IP.
- `apps/web` does not call `/api/v1/admin/`. `apps/admin` does not call the question route.
