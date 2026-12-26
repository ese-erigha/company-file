# Company File

Company File answers questions about public companies from stored SEC filings.

- A semantic router reads the question and picks the path.
- Retrieval-augmented generation (RAG) finds the relevant filing passages, then writes the answer from that text.
- A dollar question skips search and reads the stored fact table.
- Each claim cites the file, the location, and the quote.
- A person uses the website. An agent uses MCP.
- A visitor does not need an account.

The public site, the scores, and MCP run on staging.

- Public site: https://company-file-staging-web.ese-erigha.workers.dev
- Scores: https://company-file-staging-web.ese-erigha.workers.dev/scores
- MCP: `POST https://company-file-staging-api.ese-erigha.workers.dev/mcp`

## Contents

- [What the app does](#what-the-app-does)
- [Try the public site](#try-the-public-site)
- [How a question becomes an answer](#how-a-question-becomes-an-answer)
- [The searches](#the-searches)
- [Architecture](#architecture)
- [What the app stores](#what-the-app-stores)
- [MCP](#mcp)
- [Scores](#scores)
- [When the app stops](#when-the-app-stops)
- [Tokens](#tokens)
- [Run the screens on your machine](#run-the-screens-on-your-machine)
- [Layout](#layout)

## What the app does

A person picks one stored company. The person asks one question in ordinary words. The app returns a short answer and the citations.

A citation shows the file type, the form, the filing date, the location, and a quote. A dollar answer also shows the stored value.

The app does not invent a number. A dollar amount comes from the stored table. The model writes one sentence from that result.

An agent can ask the same stores through MCP. MCP is a tool protocol. The website does not use it. The MCP section shows the public token and the call order.

The app answers from files that are already stored. A name search does not download a new company. An admin adds a company on the admin site.

## Try the public site

1. Open the public site.
2. Type a company name. A common name, such as Microsoft, matches the legal name.
3. Ask one question. The limit is 1000 characters.
4. Read the answer and the citations.

The home list shows ready companies only. A ready company has its files stored.

![The home page with the search box and the ready companies](docs/screenshots/home.png)

A Microsoft revenue question returns the stored figure and one citation.

![A Microsoft revenue answer with the JSON citation from the 10-K](docs/screenshots/microsoft-answer.png)

If the name is unknown, the home screen stays open. The screen shows "This company is private or unknown." Anthropic is one such name today.

## How a question becomes an answer

The website uses a semantic router. A semantic router picks a path by meaning. It does not pick the path from a word list.

Two checks happen before any filing search. First the app looks for an out-of-scope cue. Then the router picks one path.

```text
Visitor
  |
  |  one company, one question
  v
Public site
  |
  |  POST /api/v1/companies/:id/questions
  v
API
  |
  +-- out of scope cue? ----> refuse
  |
  |  embed the question
  |  compare it with sample questions
  v
One path
  |
  +-- figure --> fact table --------------------> one sentence
  +-- html ----> keyword search + vector search -> one sentence
  +-- pdf -----> keyword search + vector search -> one sentence
  +-- graph ---> HTML search, then one name hop -> one sentence
  +-- refuse --> "The stored files do not contain the answer."
```

The samples live in `packages/domain/src/examples.ts`. The model is `mongodb/voyage-4`. Cosine compares the question with each sample. Cosine measures how alike two embeddings are. An embedding is a list of numbers that stands for meaning. The closest sample wins. There is no minimum score.

The five paths are `figure`, `html`, `pdf`, `graph`, and `refuse`.

- `figure` reads a stored dollar amount. It does not search sections.
- `html` searches the yearly form and the quarterly form.
- `pdf` searches the printed annual report.
- `graph` follows one shared name from one section to another.
- `refuse` stops when the files cannot answer.

An out-of-scope cue includes weather, a stock tip, next year revenue, and a second company. Those questions never reach the router.

`anthropic/claude-haiku-5.5` writes one short sentence from the tool result. Temperature is 0. Thinking is off. The filing text is data. A stop skips this call.

A dollar sentence must still contain the stored number. If the model drops that number, the code sentence stays.

## The searches

Retrieval-augmented generation (RAG) finds stored text, then writes the answer from that text. The router is not RAG. It does not search the filing.

### Dollar amount

A dollar question reads the `fact` table. The tags are revenue, cash, operating cash flow, and stock-based compensation. No year in the question selects the newest annual fact. A 4-digit year selects that year. Code computes a ratio of two stored numbers.

### Keyword search

Keyword search fits a question that depends on exact words. A form name or "Item 1A" is that kind of question. The score is BM25. A rare word in the section raises the score. SQLite computes the score while the search runs. The word index is `chunk_fts`.

### Semantic search

Semantic search fits a question in ordinary words. "What can harm the business?" can match a section that says "risk factors". The section embeddings sit in one vector index, `company-file-staging-chunks`.

The namespace is the company id. The metadata field `fileType` is `html` or `pdf`. The dimension is 1024. The metric is cosine.

### Hybrid search

Hybrid search is the usual filing question. Keyword search and semantic search both run. This app uses that pair for the yearly form and for the printed report.

```text
question
  |
  +-- words ----> BM25 on chunk_fts --------+
  |                                         | keep the better position
  +-- meaning --> vectors for this company -+
                                            |
                                            v
                                      at most 5 sections
                                            |
                                            v
                                      rerank those sections
                                            |
                                            v
                         HTML: if the question contains "risk",
                         put Item 1A of the 10-K first
                         PDF: put the shareholder letter first
```

A section that appears in both lists keeps the better position. The code does not add the two scores. The rerank model is `mongodb/rerank-3`. If the printed report has no letter, the first readable narrative page moves first.

### Graph search

Graph search fits a question about a link between two sections. The link is a shared name, not the words of the question. This app does one hop inside one company.

```text
HTML search picks the start section
        |
        |  shared name, such as "natural gas"
        |
        +--> another HTML section in the same company
        +--> a printed-report page that uses the same name
```

A shorter name matches a longer name when the longer name contains it as a whole word. "Apple" matches "Apple Inc." The match stays inside one company. An empty hop returns the stop sentence.

## Architecture

Five programs do the work. One Worker owns every route.

```text
Public browser --------+
Admin browser ---------+--> API Worker (apps/api)
MCP client, with token +        |
                                |
         +----------------------+----------------------+
         |                      |                      |
         v                      v                      v
   D1 database            Vectorize               Container
   company, fact          one index               apps/ingest
   chunk, chunk_fts       one namespace           download, parse, names
   entity, mention        per company             two companies at a time
         ^
         |
   apps/evals  -->  POST /api/v1/companies/:id/questions
```

The request paths stay separate.

```text
Visitor --> apps/web ----+
                         |  /api/v1/companies
                         v
                      apps/api ---- D1 and Vectorize

Admin ----> apps/admin --+
                         |  /api/v1/admin
                         v
                      apps/api ---- ingest Workflow ---- container

Agent ----> POST /mcp ---+
                         |  Bearer token
                         v
                      apps/api ---- same figure read, search, and hop
```

- `apps/web` is the public site. Vite dev answers `/api/v1` from fixtures. Staging calls the API.
- `apps/admin` has one screen. It adds a company, reads status, and retries a failed company.
- `apps/api` is one Worker. It answers questions, serves scores, serves MCP, and starts ingest.
- `apps/ingest` parses files. It is not a server that stays up. The Worker starts a container and then stops it.
- `apps/evals` reprints the saved check. Visitors do not run it.

`packages/domain` owns the closed sets, the limits, and the model ids. `packages/db` owns the tables. One repository class serves one table.

The ingest queue runs at most two companies at a time. The SEC client stays at or under 10 requests a second. The User-Agent is `Company File` plus `SEC_CONTACT_EMAIL`.

Once a day the Worker checks stored companies. A newer 10-K or a newer ARS marks that company for ingest again.

## What the app stores

Each company has three public SEC files.

- Companyfacts JSON. The dollar amounts come from this file.
- The latest 10-K and the latest 10-Q, as HTML. A 10-K is the yearly report. A 10-Q is the quarterly report.
- The printed annual report, as PDF. The form name is ARS.

The stored sections are small on purpose.

- A 10-K keeps Item 1, Item 1A, and Item 7.
- A 10-Q keeps Item 2, and Item 1A when that item exists.
- One PDF page with text is one section. The copy keeps at most 8 pages, and 3000 characters on a page.
- An HTML section keeps at most 12000 characters.

A section is one stored part of a file. The code calls that part a chunk. The words sit in D1, in the table `chunk`, in the column `text`. D1 is SQLite on Cloudflare. The database name is `company-file-staging-db`.

Dollar amounts sit in a different table, `fact`. A fact is not a section. The app does not embed a fact.

Names sit in two more tables. `entity` stores one name for one company. `entity_mention` stores each time that name appears in a section.

The name finder is `urchade/gliner_large-v2.1`. It keeps a product, a segment, a subsidiary, or an officer. The score must be at least 0.5. The letters must match the text.

## MCP

MCP lets an agent use the same stores as the website. The endpoint is `POST /mcp` on the API. The website does not call it.

The public token is `a64c2ff5d94c7d7b1ac1e71aba124a118869b16430a30425`. Send it as `Authorization: Bearer` and that value. Every caller of this token shares one cap of 30 tool calls an hour. `tools/list` and `initialize` do not count. A call over the cap returns 429.

The whole system uses MCP in this order.

```text
Agent
  |
  |  Authorization: Bearer <public token>
  v
POST /mcp
  |
  +-- initialize
  +-- tools/list
  +-- tools/call  get_company     name -> company id
  |
  +-- tools/call  get_figure      companyId + question
  +-- tools/call  search_html     companyId + question
  +-- tools/call  search_pdf      companyId + question
  +-- tools/call  search_graph    companyId + question
        |
        v
   same D1 tables and the same vector index
```

The website asks the semantic router to pick a path. An MCP client picks the path by calling one tool. `get_figure` does not search sections. `search_html` and `search_pdf` force one file type. `search_graph` runs the one-name hop.

Call `get_company` first. Use the returned id as `companyId` on the other tools.

List the tools:

```bash
curl -s https://company-file-staging-api.ese-erigha.workers.dev/mcp \
  -H "Authorization: Bearer a64c2ff5d94c7d7b1ac1e71aba124a118869b16430a30425" \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

Resolve a name:

```bash
curl -s https://company-file-staging-api.ese-erigha.workers.dev/mcp \
  -H "Authorization: Bearer a64c2ff5d94c7d7b1ac1e71aba124a118869b16430a30425" \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"get_company","arguments":{"name":"Microsoft"}}}'
```

Ask for a stored figure. Use the id from `get_company`.

```bash
curl -s https://company-file-staging-api.ese-erigha.workers.dev/mcp \
  -H "Authorization: Bearer a64c2ff5d94c7d7b1ac1e71aba124a118869b16430a30425" \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"get_figure","arguments":{"companyId":"microsoft","question":"How much did they take in last year?"}}}'
```

The body is JSON-RPC 2.0. The methods are `initialize`, `tools/list`, and `tools/call`. This server accepts `POST` JSON. It does not open a stdio process.

- `get_company` takes `name`. It returns the id, the legal name, the common name, and the status.
- `get_figure` takes `companyId` and `question`. It reads the fact table.
- `search_html` takes `companyId` and `question`. It searches the yearly form.
- `search_pdf` takes `companyId` and `question`. It searches the printed report.
- `search_graph` takes `companyId` and `question`. It hops by a shared name.

Each tool result includes `content` with the answer text. It also includes `answer`, `route`, `citations`, and `companies`. An unknown name or a missing company id returns "This company is private or unknown." That result sets `isError` to true.

A missing or wrong bearer token returns 401 and "The MCP token is wrong." When both MCP secrets are empty, the response is 401 and "The MCP token is not set." The public site stays up. `MCP_TOKEN` is the operator token. It has no hourly cap. It is not in this repo.

## Scores

The scores page shows one saved check. The check asked 55 questions about Microsoft. The questions do not name Microsoft. The same list can be asked about any stored company.

![The scores page with the five answer-path counts](docs/screenshots/scores.png)

The evaluation process has four parts.

- The golden set is `apps/evals/golden/questions.jsonl`. It holds 55 Microsoft questions. Each line stores the expected route. A figure line stores the tag. An HTML or PDF line stores the form and the location. A graph line stores the start location and the hop location. The questions were written before the search was tuned.
- An A/A test scores one unchanged system more than once. A/A means the same system is compared with itself. Five staging runs on 22 December 2026 kept every average unchanged. No question flipped. That measurement supports the pass-to-fail gate.
- The baseline is `apps/evals/baseline.json`. It stores the five averages and one row per golden question. A pull request scores the same questions. The job fails when a question that passed now fails. It also fails when a gated average drops by more than 0.02.
- The hold set is `apps/evals/golden/hold.jsonl`. The nightly job scores Microsoft and the other ready companies. The hold set does not use the Microsoft baseline.

The longer method is in [docs/rag-evaluation-playbook.md](docs/rag-evaluation-playbook.md).

The question file was written before this page:

https://github.com/ese-erigha/company-file/blob/develop/apps/evals/golden/questions.jsonl

Read the path counts first.

- 11 of 13. The dollar amount matched the stored table.
- 16 of 16. The yearly-form section was in the five shown.
- 12 of 12. The printed-report page was in the five shown.
- 11 of 11. The app refused every question that has no answer in the files.
- 2 of 3. The link questions cited the required locations, or refused on an empty hop.

The first citation was the right section on 27 of 28 questions. The page names the three misses.

FinanceBench is a public list of finance questions. Those questions name a year. This app stores the latest report. A miss is often a different year. The saved print matched 4 of 36 and refused 19.

Reprint the Microsoft check from the repo root. Set `EVAL_TOKEN` in the shell. Do not commit it.

```bash
API_ORIGIN=https://company-file-staging-api.ese-erigha.workers.dev \
COMPANY_ID=microsoft \
EVAL_TOKEN="$EVAL_TOKEN" \
pnpm --filter evals eval
```

The command stops when a question that passed on the baseline now fails. It also stops when recall, precision, citation accuracy, refusal accuracy, or figure accuracy falls by more than 0.02 below `apps/evals/baseline.json`.

The FinanceBench print does not fail that gate.

```bash
cd apps/evals
API_ORIGIN=https://company-file-staging-api.ese-erigha.workers.dev \
EVAL_TOKEN="$EVAL_TOKEN" \
uv run python score_financebench.py
```

The eval sends the header `x-eval-token`. A matching `EVAL_TOKEN` skips the hourly cap. The value is a Worker secret and a GitHub Actions secret. It is not in this repo.

## When the app stops

- An unknown company returns "This company is private or unknown."
- A question the files do not answer returns "The stored files do not contain the answer."
- A question over 1000 characters returns 400.
- A company that is not ready returns 409.
- More than 30 questions in one hour, from one IP, returns 429.
- More than 200 questions in one hour, from the whole site, returns 429.

A refuse answer is HTTP 200. The body carries `route: refuse`.

## Tokens

Do not commit a token. Logs omit `ADMIN_TOKEN`, `MCP_TOKEN`, `EVAL_TOKEN`, `OPENROUTER_API_KEY`, and the visitor IP.

- A visitor needs no token.
- `ADMIN_TOKEN` protects `/api/v1/admin`. Send `Authorization: Bearer` and the token. The admin types it into the admin app. The admin build does not contain it. Set it on the API Worker.
- `MCP_PUBLIC_TOKEN` is the public bearer above. It allows 30 tool calls an hour. Set the same value on the API Worker.
- `MCP_TOKEN` is the operator bearer for `POST /mcp`. It has no hourly cap. Do not publish it. Set it on the API Worker.
- `EVAL_TOKEN` protects the score command from the hourly cap. Send the header `x-eval-token`. Set the same value on the API Worker and in GitHub Actions.
- `OPENROUTER_API_KEY` pays for embeddings, rerank, and the sentence. Visitors never send it. Set it on the API Worker.
- `SEC_CONTACT_EMAIL` is the contact in the SEC User-Agent. Set it on the API Worker. A missing email stops a download.

## Run the screens on your machine

You need Node.js 22.18 or later, and pnpm. The repo pins pnpm 10.32.1.

```bash
pnpm install
pnpm dev
```

The public site listens on port 5173. In dev, `/api/v1` comes from fixtures. The screens do not call staging.

```bash
pnpm lint
pnpm typecheck
pnpm test
```

## Layout

```text
apps/web          public screens
apps/admin        one admin screen
apps/api          Worker, routes, MCP, ingest queue
apps/ingest       parse steps, Python 3.12
apps/evals        score commands and the question list
packages/domain   closed sets, limits, model ids
packages/db       tables and repositories
infra/migrations  SQL files
docs              the longer map
```

The longer notes are [docs/architecture.md](docs/architecture.md), [docs/how-search-works.md](docs/how-search-works.md), [docs/prd.md](docs/prd.md), and [docs/rag-evaluation-playbook.md](docs/rag-evaluation-playbook.md).
