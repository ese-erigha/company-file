# Company File

Company File answers one question about one public company. Each claim cites a filing that is already stored. A visitor does not need an account.

The public site, the scores, and the API are on staging.

- Public site: https://company-file-staging-web.ese-erigha.workers.dev
- Scores: https://company-file-staging-web.ese-erigha.workers.dev/scores
- Admin: https://company-file-staging-admin.ese-erigha.workers.dev
- API: https://company-file-staging-api.ese-erigha.workers.dev

## What you do

1. Type a company name. A common name, such as Microsoft, matches the legal name.
2. Ask one question in ordinary words. The limit is 1000 characters.
3. Read the answer and the citations.

A citation shows the file type, the form, the filing date, the location, and a quote.

The public list shows ready companies only. A ready company has its files stored. A missing file leaves the company failed.

## When the app stops

- An unknown company returns "This company is private or unknown."
- A question the files do not answer returns "The stored files do not contain the answer."
- A question over 1000 characters returns 400.
- A company that is not ready returns 409.
- More than 30 questions in one hour, from one IP, returns 429.
- More than 200 questions in one hour, from the whole site, returns 429.

The app does not invent a number. A dollar amount comes from the stored table.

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

Names sit in two more tables. `entity` stores one name for one company. `entity_mention` stores each time that name appears in a section. The name finder is `urchade/gliner_large-v2.1`. It keeps a product, a segment, a subsidiary, or an officer when the score is at least 0.5 and the letters match the text.

## How a question becomes an answer

Two choices happen, in order. A switch picks the store. A filing store then searches that store.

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
  |  embed the question
  |  compare it with sample questions
  v
One path
  |
  +-- dollar amount --> fact table ------------------> one sentence
  +-- yearly form ----> keyword search + vector search -> one sentence
  +-- printed report -> keyword search + vector search -> one sentence
  +-- link -----------> yearly form, then one name hop -> one sentence
  +-- stop -----------> "The stored files do not contain the answer."
```

The switch is a semantic router. A semantic router picks a path by meaning. It does not pick the path from a word list.

The samples live in `packages/domain/src/examples.ts`. The model is `mongodb/voyage-4`. Cosine compares the question with each sample. Cosine measures how alike two embeddings are. An embedding is a list of numbers that stands for meaning. The closest sample wins. There is no minimum score. A stop wins only when a stop sample is the closest sample.

The five paths are `figure`, `html`, `pdf`, `graph`, and `refuse`.

## The kinds of search

Retrieval-augmented generation (RAG) finds stored text, then writes the answer from that text. This app uses more than one kind. The router is not RAG. It does not search the filing.

### Keyword search

Keyword search fits a question that depends on exact words. A form name or "Item 1A" is that kind of question. The score is BM25. A rare word in the section raises the score. SQLite computes the score while the search runs. The word index is `chunk_fts`. A plain read of that table shows an empty `rank`. The rank appears only during a match.

### Semantic search

Semantic search fits a question in ordinary words. "What can harm the business?" can match a section that says "risk factors". The section embeddings sit in one vector index, `company-file-staging-chunks`. The namespace is the company id. The metadata field `fileType` is `html` or `pdf`. Both file types share that one index. The dimension is 1024. The metric is cosine.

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
                         when the question contains "risk",
                         put Item 1A of the 10-K first
```

A section that appears in both lists keeps the better position. The code does not add the two scores. The rerank model is `mongodb/rerank-3`. The risk rule runs after the rerank. The strings `Item 1A` and `10-K` are in the code. A risk question that never says "Item 1A" still gets that section first.

### Graph search

Graph search fits a question about a link between two sections. The link is a shared name, not the words of the question. This app does one hop inside one company.

Picture two posts.

```text
Post A: "Lunch at Blue Bottle with Maya."
Post B: "Maya flew to Lisbon."

entity Maya
  mention 1 -> Post A
  mention 2 -> Post B
```

The search opens Post A. The name Maya points at Post B. Post B is in the answer because both posts mention Maya.

Exxon Mobil works the same way. Item 1A and Item 1 are the posts. "natural gas" is Maya. The hop also reaches page 9 of the printed report, because that page mentions the same name.

```text
Item 1A of the 10-K          the start, position 1
        |
        |  entity "natural gas"
        |
        +--> Item 1 of the 10-K
        +--> page 9 of the printed report
```

Only position 1 of the search list is kept. Later rows are kept when they share a name. An empty hop returns the stop sentence. Microsoft has no shared name between Item 1 and Item 1A, so that question stops.

### Dollar amount

A dollar question does not search sections. The code reads `fact`. The tags are revenue, cash, operating cash flow, and stock-based compensation. No year in the question selects the newest annual fact. A 4-digit year selects that year. A ratio of two stored numbers is computed in code.

## The sentence

`anthropic/claude-haiku-5.5` writes one short sentence from the tool result. Temperature is 0. Thinking is off. The filing text is data. A stop skips this call.

A dollar sentence must still contain the stored number. When the model drops that number, the code sentence stays. An example is "Revenue for 2024-09-28 was 391035000000 USD."

## Architecture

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
```

Four programs do the work.

- `apps/web` is the public site. Vite dev answers `/api/v1` from fixtures. Staging calls the API.
- `apps/admin` has one screen. It adds a company, reads status, and retries a failed company.
- `apps/api` is one Worker. It answers questions, serves scores, and starts ingest. `app.ts` holds no business rules.
- `apps/ingest` parses files. It is not a server that stays up. The Worker starts a container and then stops it.

`packages/domain` owns the closed sets, the limits, and the model ids. `packages/db` owns the tables. One repository class serves one table.

The ingest queue runs at most two companies at a time. The SEC client stays at or under 10 requests a second. The User-Agent is `Company File` plus `SEC_CONTACT_EMAIL`.

Once a day the Worker checks stored companies. A newer 10-K or a newer ARS marks that company for ingest again.

## Scores

The scores page shows one saved check. The check asked 55 questions about Microsoft. The questions do not name Microsoft. The same list can be asked about any stored company.

The question file was written before this page:

https://github.com/ese-erigha/company-file/blob/develop/apps/evals/golden/questions.jsonl

Read the three large counts first.

- 28 of 28. The right section was one of the five the app showed.
- 27 of 28. The first section the app showed was the right one.
- 11 of 13. The number in the answer matched the stored number.

Two counts need a sentence.

- Extra sections, 0.200. The app shows 5 sections. The test marks 1 as the right one. The best this count can be is 0.200.
- Refused to answer, 11 of 11. The app refused every question that has no answer in the files.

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

## MCP

MCP is a tool endpoint for an agent. It is `POST /mcp` on the API. The website does not use it.

The public token is `a64c2ff5d94c7d7b1ac1e71aba124a118869b16430a30425`. Send it as `Authorization: Bearer` and that value. Every caller of this token shares one cap of 30 tool calls an hour. `tools/list` and `initialize` do not count. A call over the cap returns 429.

```bash
curl -s https://company-file-staging-api.ese-erigha.workers.dev/mcp \
  -H "Authorization: Bearer a64c2ff5d94c7d7b1ac1e71aba124a118869b16430a30425" \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

The body is JSON-RPC 2.0. The methods are `initialize`, `tools/list`, and `tools/call`.

- `get_company` takes `name`. It returns the id, the legal name, the common name, and the status.
- `get_figure` takes `companyId` and `question`. It reads the fact table. It does not search sections.
- `search_html` takes `companyId` and `question`. It searches the yearly form.
- `search_pdf` takes `companyId` and `question`. It searches the printed report.

Call `get_company` first. Use the returned id as `companyId` on the other tools.

```json
{
  "jsonrpc": "2.0",
  "id": 2,
  "method": "tools/call",
  "params": {
    "name": "get_company",
    "arguments": { "name": "Microsoft" }
  }
}
```

A missing or wrong bearer token returns 401 and "The MCP token is wrong." When both MCP secrets are empty, the response is 401 and "The MCP token is not set." The public site stays up. `MCP_TOKEN` is the operator token. It has no hourly cap. It is not in this repo.

The graph hop is not its own MCP tool. The public question route runs that hop. `search_html` and `search_pdf` force one file type.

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

The longer notes are [docs/architecture.md](docs/architecture.md), [docs/how-search-works.md](docs/how-search-works.md), and [docs/prd.md](docs/prd.md).
