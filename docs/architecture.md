# System Architecture Document: Company File

This file owns the design. [prd.md](prd.md) is the live spec. [features.md](features.md) owns the build order. [tech-spec.md](tech-spec.md) is the plain-language walkthrough.

## 1. Summary

Company File answers one question about one public company. Each claim cites a filing that is already stored.

Four programs do the work.

- `apps/web` draws the public screens. It calls only the public company routes. It does not parse a filing, and it does not call an admin route.
- `apps/admin` is a separate small app. It has one screen: add a company, read every status, start a pending company, and retry a failed company. It calls only `/api/v1/admin/`. It does not answer questions.
- `apps/api` is one Worker. It answers questions, and it starts the ingest Workflow. It has no queue.
- `apps/ingest` holds the parse steps. The Workflow calls them. They are not a server that stays up.
- `apps/evals` is a command. It prints the score. Visitors do not run it.

Python parses HTML and PDF. A Worker request is too short for that parse, so the Workflow runs the parse in a Cloudflare Container, then stops the container. The API and the web app are TypeScript. A controller parses the request and calls one use case.

The API and the Workflow share one D1 database. D1 is SQLite on Cloudflare. The file holds the business tables and the keyword index. Vectorize holds one vector per chunk. The index name is `company-file-staging-chunks`.

## 2. Code rules

An admin adds a company in `apps/admin`. The API saves the row and starts the ingest Workflow. `apps/web` does not start ingest.

- The browser calls only the API.
- `app.ts` mounts the routes and holds no rules.
- A controller parses the request and calls one use case.
- A use case decides, then calls a repository.
- `packages/domain` owns the closed sets and the limits.
- `packages/db` owns the tables. One repository class serves one table.
- One repository method writes one kind of change. Do not pass a whole row into one update.
- The public prefix is `/api/v1`. JSON fields are camelCase.
- An error body is `{ "error": { "code", "message" } }`.
- The public app calls `fetch` only in `apps/web/src/services/api/http-client.ts`.
- The admin app calls `fetch` only in `apps/admin/src/services/api/http-client.ts`.
- The API allows two origins: the public app and the admin app.
- A timestamp is epoch milliseconds. The caller sets it. The database sets no default.
- Phase 3 exposes tools on the same use cases. It does not add an answer path.

## 3. Topology

```text
[ Visitor browser ]
    │  HTTPS
    ▼
[ apps/web ]                         public screens only
    │  GET /api/v1/companies
    │  GET /api/v1/companies?name=
    │  POST /api/v1/companies/:id/questions
    ▼
[ apps/api · one Worker ]

[ Admin browser ]
    │  HTTPS, other address
    ▼
[ apps/admin ]                       one screen
    │  POST /api/v1/admin/companies
    │  GET  /api/v1/admin/companies
    │  POST /api/v1/admin/companies/:id/retries
    ▼
[ apps/api · one Worker ]
  ├── CompanyIngest Workflow         one company, then the next
  ├── daily check                    stored companies only
  └── POST /mcp                      phase 3, Bearer token
    │
    ▼
[ packages/db repositories ]
    │
    ▼
[ D1 · one SQLite database ]
  ├── company, fact, chunk, question_trace
  └── keyword index (FTS5 BM25)

[ Vectorize · company-file-staging-chunks ]
  └── one namespace per company, one vector per chunk

[ Cloudflare Container ]
  SEC EDGAR → parse → replace facts and chunks → set status
  The Workflow starts it and stops it.

[ apps/evals · command ]
  golden/questions.jsonl → score_answers.py → report.json and the gate
```

The pairings are fixed.

- `apps/web` calls the three public company routes and no admin route.
- `apps/admin` calls the three admin routes and no question route.
- `apps/api` owns every route. Neither app parses a filing.
- `CompanyIngest` calls `apps/ingest`. The eval command does not call the admin app.

## 4. Closed sets and limits

`packages/domain` owns each set. App code compares a member of the set. App code does not compare a raw string.

- File type: `json`, `html`, `pdf`.
- Form: `10-K`, `10-Q`, `ARS`.
- Company status: `pending`, `ready`, `failed`.
- Route: `figure`, `html`, `pdf`, `refuse`, `graph`. The router returns `graph` when a graph sample is the closest sample.
- Fact kind: `annual`, `quarterly`.
- Figure: `revenue`, `cash`, `operatingCashFlow`, `stockBasedCompensation`.
- Entity type, from phase 4: `product`, `segment`, `subsidiary`, `officer`.

The domain package also holds the limits.

- `SEC_MAX_REQUESTS_PER_SECOND` is 10.
- `QUESTION_MAX_CHARS` is 1000.
- `QUESTION_HOURLY_LIMIT` is 30. The window is one hour per visitor IP. `QUESTION_GLOBAL_HOURLY_LIMIT` is 200 for the whole site in that same hour.
- `PASSAGE_LIMIT` is 5. The eval counts a hit in the top 5. The answer path sends those 5 passages to the model.
- `ROUTE_MIN_SIMILARITY` is empty. The closest sample wins. Set a floor from the golden file before a weak match must stop. Do not guess it.
- The XBRL tag list for each figure. Add a tag when a stored filing uses it for that figure. The fact query reads the list. The model does not choose a tag.
- `EMBEDDING_MODEL_ID` and `ANSWER_MODEL_ID`. Section 8 names the models. The ingest job and the API use the same embedding id.
- The answer-model price and the embedding price. Leave each price unset until the vendor page states it. The eval command prints a dollar cost only when that price is set.
- The stop sentences in [prd.md](prd.md). The web app and the API read them from the domain package.

`PASSAGE_LIMIT` is the version 1 merge size. Raise it only when a printed eval shows that the correct passage falls past the cut.

## 5. Data

### Business tables

Timestamps are epoch milliseconds. The caller sets `updatedAt` on a company row. The database sets no default. Fact and chunk have no timestamp column.

- Company: id, legal name, common name, CIK, status, failure reason, updated at.
- Fact: id, company id, tag, period, kind, unit, value, form, filing date, archive URL.
- Chunk: id, company id, file type, form, filing date, location, text, archive URL. The row has no vector column.
- Question trace: id, company id, question, route, citation locations, answer, latency, input tokens, output tokens, created at. The row stores no visitor IP and no secret.

A fact is not a chunk. Do not embed a fact. Location is an item name for HTML, such as `Item 1A`. Location is a page number for PDF.

Store `value` as text. Keep the exact SEC value. Do not store a binary float.

The company id links a fact and a chunk to the CIK. Do not copy the CIK onto those rows.

### Indexes

HTML chunks and PDF pages go into both indexes. A fact goes into neither.

- The keyword index is an FTS5 table on chunk text. A query includes the company id and the file type.
- Vectorize holds one vector for each chunk. The namespace is the company id. The vector id is the chunk id. Keep each id under 64 bytes.
- The vector metadata is `fileType` and `form`. Create those metadata indexes before the first upsert. A query filters on `fileType`.
- The index dimension is 1024 and the metric is cosine. That dimension is the `voyage-4` default. A later model creates a new index.
- An upsert is asynchronous. A vector is searchable only after Vectorize processes the mutation.
- FTS5 and Vectorize are indexes. They are not business tables.

### Repository classes

- `company.repository.ts` finds a company by legal name or common name, lists ready companies, and sets status. A query that matches two ready companies returns both.
- `fact.repository.ts` holds one query per figure. It returns the stored row. It does not call an index.
- `chunk.repository.ts` replaces chunks for one company and reads chunks by company id and file type. It does not write a vector.
- `question-trace.repository.ts` inserts one question trace. It does not update a prior row.
- The API Worker binds Vectorize as `CHUNK_VECTORS`. The container does not call Vectorize. The Workflow embeds the chunks and upserts them.

A replace of facts or chunks for one company runs in one transaction. The second run of the same filing writes the same rows. It does not insert a second copy.

## 6. Ingest

The admin app adds a company. The form has a legal name and a common name. The API inserts a missing legal name as `pending` and starts `CompanyIngest`. It does not hardcode the 15 names.

`CompanyIngest` selects rows with status `pending` or `failed`. It ingests one row, then the next row. A second start while a run is active does not start a second run.

1. Resolve the name to a CIK from the SEC company list. Store the CIK on the row.
2. Download submissions, the companyfacts JSON, the latest 10-K HTML, the latest 10-Q HTML, and the ARS PDF.
3. Load the four figures into `fact`. Set `kind` to `annual` or `quarterly` from the filing. Set `form` and the filing date from that filing. One query path per figure. Skip every other XBRL tag.
4. Parse the 10-K into Item 1, Item 1A, and Item 7. Parse the 10-Q into Item 2, and Item 1A when that item exists. Skip Item 1 of a 10-Q. Keep each table whole. Split a long item on block boundaries. Do not split a table. The chunk location is the item name.
5. Parse the ARS PDF from the text layer, one page at a time. One page is one chunk. The location is the page number.
6. When a page has no text layer, log the page number and skip that page. A skipped page does not fail the company.
7. Replace the facts and the chunks for that company in D1. Delete the previous vectors in that company namespace.
8. Embed each HTML chunk and each PDF page with `input_type` `document`. Upsert those vectors. Record the time immediately before the upsert.
9. Call `describe()`. When `processedUpToDatetime` is earlier than that time, the step fails and the Workflow retries. Then set `ready`.
10. On a missing file or an exception, set `failed`, store the reason, and continue with the next row.

A company needs the companyfacts JSON, the latest 10-K, the latest 10-Q, and the ARS PDF. A missing file sets `failed`. A courtesy PDF of the 10-K is not a source. The only PDF is the ARS.

When a 10-Q has no Item 1A, skip that item. Do not invent the text. Do not store Item 7 from a 10-Q.

Send one User-Agent on every SEC request. The value is `Company File <email>`. The email comes from `SEC_CONTACT_EMAIL`. A missing email stops the command. Do not use a default.

Stay at or under 10 requests per second. One HTTP client owns that wait. Count every SEC request.

The Workflow does not read every EDGAR filer. Once a day it reads the submissions for each stored company. When the latest 10-K or the latest ARS is newer than the stored filing, it sets that row to `pending` and starts `CompanyIngest`.

The same filing is safe to ingest twice.

## 7. API

Hono mounts the routes in `apps/api/src/app.ts`.

```text
apps/api/src/domain/companies/
  companies.controller.ts
  companies.schema.ts
  usecases/find-company.usecase.ts
apps/api/src/domain/questions/
  questions.controller.ts
  questions.schema.ts
  usecases/route-question.usecase.ts
  usecases/answer-question.usecase.ts
```

The companies controller calls `find-company`. The questions controller calls `answer-question`. `answer-question` calls `route-question`, then runs that one path. The controller does not query the database.

### Routes

- `GET /api/v1/companies` returns the companies with status `ready`.
- `GET /api/v1/companies?name=` matches the legal name or the common name, with no regard to case. One match returns that company. Two ready matches return both, and the screen waits. No match returns `404`.
- `POST /api/v1/companies/:id/questions` accepts `{ "question" }` and returns the answer, the route, and the citations. A question over `QUESTION_MAX_CHARS` returns `400`. A visitor over `QUESTION_HOURLY_LIMIT` returns `429`.
- `POST /api/v1/admin/companies` accepts `{ "legalName", "commonName" }`. Every admin route requires `Authorization: Bearer` with `ADMIN_TOKEN`. This route inserts a `pending` row, starts `CompanyIngest`, and returns `201`.
- `GET /api/v1/admin/companies` returns every company, including `pending` and `failed`.
- `POST /api/v1/admin/companies/:id/retries` sets that row to `pending` and starts `CompanyIngest`.

Use these status codes.

- `200` for a read, and for an answer. A refuse route is `200`. The body carries `route: refuse`.
- `404` when the name or the id is unknown.
- `409` when the company status is not `ready`.
- `401` when the admin token or the MCP token is missing.
- `400` for a bad request, including a question over 1,000 characters.
- `429` when one visitor is over 30 questions in the current hour, or the whole site is over 200.
- `500` for an unexpected failure.

`GET` by name returns a `pending` or `failed` row. The body includes `status` and `failureReason`. The company page shows the stop and does not send a question.

### Answer path

`route-question` embeds the question and returns the nearest route. Section 8.2 describes that router. The route meanings are:

- `figure` when the question is nearest to a stored-figure example, including stock-based compensation as a share of revenue. Code loads the facts and divides for that share. The model does not divide.
- `html` when the question is nearest to a narrative example, including narrative about a stored figure.
- `pdf` when the question is nearest to a glossy-report example.
- `refuse` when the question is out of scope, when the nearest examples are a second company, when the score is under `ROUTE_MIN_SIMILARITY`, or when the stored figures cannot supply the requested number. An out-of-scope question asks for a fact the filings do not hold, such as next year revenue or the weather.

Then `answer-question` runs the path.

1. `figure` reads one fact, or the two facts for the ratio. A 4-digit year in the question selects that year. No year selects the newest `annual` fact. A year with no row returns `refuse`. The model does not pick the period. The model receives the stored value. This path does not query the keyword index or the passage vectors.
2. `html` runs the keyword index and Vectorize. The namespace is that company. The metadata filter is file type `html`. Vectorize returns chunk ids. D1 loads those rows and keeps that order. The search covers every stored HTML section. The citation names the section.
3. `pdf` runs the same two indexes with file type `pdf`. The citation shows the form, the filing date, and the page.
4. Merge the two lists. A chunk that appears in both lists keeps the better rank. Sort by that rank. Keep `PASSAGE_LIMIT` chunks. Ask Vectorize for ids only, with `topK` equal to that limit. Rerank that list with `mongodb/rerank-3`. When the question contains "risk", place Item 1A of the 10-K first. A PDF search places the shareholder letter first. When no letter page exists, it places the first readable narrative page first.
5. An empty list returns `refuse`.
6. The model writes the sentence from the tool result only.

### Disagree check

This check is code. The model does not compare values and does not pick a winner.

- On `figure`, read PDF chunks for that company through `chunk.repository`. Do not call either search index. Add a PDF citation only when a page states that figure, for that period, with a different value and the same unit.
- On `pdf`, read the matching fact through `fact.repository`. When the stored value and a number on the retrieved page differ, return both citations.
- When the page does not state one clear value, return the single source the route already chose.
- Do not convert units. When the unit differs, return both citations.
- The route value stays `figure` or `pdf`.

A narrative `html` answer does not add a fact citation.

### Graph hop (phase 4)

The route is `graph`. The question asks how a business named in one passage connects to a risk, or to the glossy report. The example is "What risk does Item 1A state for the business Item 1 describes?"

1. Hybrid search finds the start passage in that company.
2. Read the entity spans on that passage. A span is an exact name from the chunk text. The type is product, segment, subsidiary, or officer.
3. Walk one edge to a chunk in another section or another file in the same company. The names match when they are the same span, or when the longer span contains the shorter span as a whole word. Do not apply that match across companies.
4. Return the start citation and the hopped citation. Each citation shows the form and the filing date. Keep at most `PASSAGE_LIMIT` hopped chunks.
5. An empty hop returns `refuse`. A question that names a second company returns `refuse` and walks no edge.

Ingest writes the spans when it writes the chunks. The same SQLite file holds them. A fact has no entity row. A second run replaces the spans for that company.

### Entity rows (phase 4)

- Entity: id, company id, name, type.
- Entity mention: id, entity id, chunk id.

## 8. Models

Every hosted model call goes through OpenRouter. One key, `OPENROUTER_API_KEY`, covers embeddings, the answer, and a later rerank. Set a spend ceiling on that key in the OpenRouter account. Parse, the figure read, and the eval make no model call. The router calls the embedding model and does not search the passage index.

Give each job the smallest tool that can do it. A popular chat model is a poor default. It adds judgment the filing already states, and it can change a number.

The OpenRouter slugs for the chosen models are:

- Embeddings: `mongodb/voyage-4`, on `POST /api/v1/embeddings`. OpenRouter lists it at $0.06 per million tokens, with a 32,000-token input.
- Answers: `anthropic/claude-haiku-5.5`, on `POST /api/v1/chat/completions`. OpenRouter lists it at $0.10 per million input tokens and $0.50 per million output tokens. Thinking is on by default. Turn it off for this call.
- Rerank, and only in phase 5: `mongodb/rerank-3`, on `POST /api/v1/rerank`. OpenRouter lists it at $0.05 per million tokens.

Copy those prices from the OpenRouter model page into the domain package on the day you set them. The eval prints a dollar cost only after that.

Seven jobs exist. Version 1 calls `mongodb/voyage-4` for the route and for passage search, and `anthropic/claude-haiku-5.5` for the sentence. Phase 4 adds a local name finder. A reranker waits for a printed rank error. Parse, the figure value, and the eval stay free of models.

### 8.1 Parse the files

The parsers read structure. They do not summarize.

- **HTML.** A deterministic parser splits the 10-K into Item 1, Item 1A, and Item 7, and the 10-Q into Item 2 and Item 1A when that item exists. It skips Item 1 of a 10-Q and keeps each table whole. A chat model can drop a table row or rename an item. Send no HTML filing to a model for this split.
- **PDF.** A text-layer reader takes one page at a time. Skip a page with no text layer. A vision model would read that page and can misread a digit. Version 1 uses no vision model.
- **JSON facts.** The companyfacts file already carries the XBRL tags. Code selects the four figures. No model chooses a tag or a value.

### 8.2 Route the question

The router returns one closed value: `figure`, `html`, `pdf`, `refuse`, or, in phase 4, `graph`.

People will not use the example wording. "How much did they take in last year?" means revenue. A shared app has to route that question to the figure table.

- **Semantic router.** Embed the question with `mongodb/voyage-4`. Compare it with example questions for each route. The examples live in `packages/domain` and include paraphrases that omit the route word. The nearest route wins when the score clears `ROUTE_MIN_SIMILARITY`. Set that threshold from the golden file before launch. A score under it returns `refuse`.
- **Scope check.** The company id comes from the page. A question whose nearest examples are comparisons with a second company returns `refuse`. The router does not search the other company's filings.
- **Answer model as router.** Haiku can write a sentence. It is a poor router. It adds a second paid call, and it can name a route outside the closed set. Leave it off this step.

The router embeds the question only. It does not query the keyword index or the passage vectors. A figure question still does not call those indexes. When the figure path finds no stored fact, the answer is `refuse`. The router cannot invent a number.

### 8.3 Embed the passages

The semantic index exists for a paraphrase. Keyword search already runs, so the embedding model only has to recover a passage that shares the meaning and not the words.

Candidates, with the evidence that applies to that job:

- **`voyage-4`.** An independent retrieval study scored 25 embedding models on questions where BM25 missed the answer in the top 10. Finance was one of the four corpora. `voyage-4-large` led at nDCG@10 0.8514. Paired tests found no significant gap between it and `voyage-4`. OpenRouter lists `mongodb/voyage-4` at $0.06 per million tokens and `mongodb/voyage-4-large` at $0.12.
- **Cohere Embed 5 Pro.** The same study could not separate it from `voyage-4-large`. Its context window is far longer than one item or one PDF page. The extra context does no work here.
- **`Qwen3-Embedding-4B`.** Open weights, Apache 2.0. On 23 November 2026 it was rank 11 on the RTEB retrieval board among models scored on all 30 tasks. This path calls OpenRouter, so leave the local checkpoint out.
- **`Qwen3-Embedding-8B`.** The same board ranked it first. The corpus is 15 companies. The 8B model does not pay for itself on that size.
- **`Qwen3-Embedding-0.6B`.** The same board ranked it 126, and that rank used 20 of the 30 tasks. Leave it out.
- **`text-embedding-3-large`.** This is the familiar API default. An incomplete MTEB English v2 retrieval column, checked 5 November 2026, put it at 59.32. That is below the models above. Familiarity is not a retrieval result.
- **A code embedding model.** The text here is a filing, not source code. Leave code models out.

Use `mongodb/voyage-4` as `EMBEDDING_MODEL_ID`. It sits in the leading group on paraphrase questions, and the smaller model in that group is enough for this corpus. OpenRouter serves it, so the same key reaches it. Ingest and the question path call the same id. Voyage defines a document input and a query input. Send `input_type` `document` at ingest and `query` for the question when the embeddings call accepts that field. If the call rejects the field, omit it and record that in the domain package. Create the Vectorize index at 1024 dimensions. A later model change creates a new index and upserts every chunk again.

OpenRouter also lists Cohere Embed v3. That model caps each input at 512 tokens. An Item chunk can exceed that cap. Leave it off this index. Leave `voyage-code` off this index. The text is a filing, not source code. Do not mix two embedding ids in one index.

### 8.4 Write the sentence

The answer model receives the tool result and writes one short sentence. It does not choose a figure, a period, or a winner. A `refuse` result skips this call and uses the refuse sentence. A `figure` result already holds the stored value. The model only wraps that value in a sentence.

Turn reasoning off. A reasoning pass spends output tokens on a choice the tool result already made.

Candidates. OpenRouter is the bill you pay. Copy the live OpenRouter price into the domain package. Do not let the eval invent a price.

- **`anthropic/claude-haiku-5.5`.** OpenRouter lists $0.10 input and $0.50 output. The job is one faithful sentence. This is the smallest hosted model in this set, and OpenRouter serves it.
- **`gpt-5.4-mini`.** OpenAI listed $0.75 input and $4.50 output. The tracker marks it as a reasoning model. Reasoning is the cost this job does not need.
- **`gemini-3.8-flash`.** Google listed $0.75 input and $3.75 output through 31 December 2026, and the output price includes thinking tokens. The model card aims it at long agent work. That is a different job.
- **A local instruct model around 4B.** It removes the token bill. A 2026 on-device study found small generative models emit invalid structure on long inputs. Our prompt is short, so this remains a fallback, not the default.

Use `anthropic/claude-haiku-5.5` as `ANSWER_MODEL_ID`. OpenRouter serves it on the chat completions path. Set temperature to 0 and turn thinking off. The model card says thinking is on by default, and thinking tokens would bill for a choice the tool result already made. Put the answer rules before the passages. Treat filing text as data.

### 8.5 Name the entities (phase 4)

The graph stores a product, a segment, a subsidiary, or an officer only when the chunk contains that exact name. A name that drops "Inc." or swaps in an alias breaks the hop.

- **GLiNER large.** It scores spans in the source text against the four type labels. Keep a span only when the chunk contains those exact characters. This matches the hop rule.
- **spaCy with a fixed label set.** It finds persons and organizations. It does not take the labels product and segment as input. The hop needs those labels.
- **The answer model.** It can normalize a name, and a normalized name fails the exact-span test. The same 2026 study found small generative extractors return invalid structure. Use the answer model for the sentence only.

Use a GLiNER large checkpoint as `ENTITY_MODEL_ID`. OpenRouter does not host that model. It runs in the ingest container, beside the parser. Record the checkpoint id in the domain package. Drop every proposed name that is not an exact span. A second ingest of the same filing replaces the spans. Do not send this job to `anthropic/claude-haiku-5.5`. A chat model can drop "Inc." from a name, and the hop then misses.

### 8.6 Rerank (phase 5)

Version 1 keeps the better of the two ranks and stops. Add a reranker only when the correct passage is already in the list and the order is wrong. Publish the top-5 count before the change and after it.

When that test exists, freeze the candidate list and score each candidate on it. Vendor tables use different first-stage lists, so they do not pick the winner for this corpus.

- **`mongodb/rerank-3`.** OpenRouter serves it on `POST /api/v1/rerank` with the same key. A vendor run claimed a gain on long documents. An Item chunk can be long, so this is the first candidate when phase 5 starts. The gain is not an independent result. OpenRouter lists the price at $0.05 per million tokens.
- **`Qwen3-Reranker-4B`.** Open weights, and not the OpenRouter path. On the publisher's own retrieval rerank run it led `bge-reranker-v2-m3`. Leave it out while the calls go through OpenRouter.
- **Cohere Rerank.** It bills per search, and a long chunk can count as several documents. Measure that bill on the frozen list before you choose it.

Do not install any of these in phase 1.

### 8.7 Score the answers

The eval compares a stored value, a passage, or a page quote. Those checks are exact. An LLM judge would score style, and the product does not claim style. Use no judge model.

## 9. Evals

`apps/evals/golden/questions.jsonl` has one object per line. Write the lines before you tune search. That file holds 55 Microsoft questions.

Each line has `id`, `question`, `route`, and `companyId`. A figure line has `tag`. An HTML or PDF line has `form` and `location`. A graph line has `startLocation` and `hopLocation`. A refuse line has no expected value. A canary line sets `canary` to true.

`apps/evals/golden/hold.jsonl` uses the same fields for the other ready companies. The pull request job scores only the Microsoft file.

`apps/evals/score_answers.py` calls the answer path. It writes `apps/evals/report.json`. That file holds the five averages, the version fields, and one row per question.

The command prints these counts.

- The route hit count. A hit takes the expected route.
- The figure hit count. A hit takes the figure route. Figure accuracy needs the stored value in the answer. A figure question on the wrong route counts as a miss.
- The HTML top-5 count. A hit places the golden form and location in the top 5.
- The PDF top-5 count. A hit places the golden form and page in the top 5.
- The graph top-5 count. A hit cites the start location and the hop location. An empty hop location passes when the answer is the refuse sentence.
- The refuse count. A hit returns the refuse sentence and no citations.
- The median latency, and the token count of a successful answer.
- The sentence hit count. A number in an HTML, PDF, or graph answer must appear in a citation quote. This count does not fail the job.

`apps/evals/baseline.json` holds the five averages, the version fields, and one row per Microsoft question. The version fields are the golden-set hash, the answer model id, the embedding model id, the rerank model id, and the company id. The command refuses the comparison when a version field differs.

The command fails when a question that passed on the baseline now fails. It also fails when recall, precision, citation accuracy, refusal accuracy, or figure accuracy falls by more than 0.02.

`.github/workflows/eval.yml` scores a pull request that changes the answer path, ingest, the shared packages, the eval files, or a migration. The job deploys a preview only when `apps/api`, `packages/domain`, or `packages/db` changed. When the API path did not change, the job scores the staging API. A SQL change skips the preview score. That score runs after the merge.

An ingest pull request does not rebuild the stored chunks. The job log states that chunking stays unscored.

`.github/workflows/eval-staging.yml` scores the Microsoft golden set after `Deploy Staging` succeeds. `.github/workflows/eval-nightly.yml` scores Microsoft and the hold set. The nightly job does not apply the Microsoft baseline to another company.

Print a dollar cost only when the domain package has a model price.

Phase 1 writes the lines for one company, including paraphrases that omit the route word. Include refuse lines. Write each new line before you tune search again.

## 10. Request lifecycles

### A. The person opens a company

1. The home screen calls `GET /api/v1/companies` and shows the ready names.
2. The person submits a name. The web app calls `GET /api/v1/companies?name=`.
3. A `404` stays on the home screen and shows the unknown-company sentence.
4. A row with status `ready` opens `/companies/:id`.
5. A row with another status opens the company screen and shows the stop. The question box stays hidden.

### B. The person asks a question

1. The browser posts `{ "question" }` to `POST /api/v1/companies/:id/questions`.
2. The API rejects a company that is not `ready` with `409`.
3. `route-question` returns one route.
4. The use case runs the figure read or the hybrid search.
5. The disagree check may add a second citation.
6. The API stores a question trace. The trace holds the question, the route, the citation locations, the answer, the latency, and the token counts.
7. The response is one JSON body. It holds `answer`, `route`, and `citations`. A matching `x-eval-token` also returns `usage`. The API does not stream tokens.

### C. An admin adds a company

1. The admin submits a legal name and a common name in `apps/admin`.
2. The API inserts a `pending` row and starts `CompanyIngest`. The response returns before the download finishes.
3. The Workflow ingests that row, then any other `pending` or `failed` row, one at a time.
4. A failed company stores a reason. The loop continues. `apps/admin` shows the reason. Retry starts the same Workflow.
5. Once a day, the Worker checks stored companies for a newer 10-K or ARS. A newer filing sets that row to `pending` and starts the same Workflow.

### D. A client calls a tool (phase 3)

The server lives in `apps/api/src/mcp/mcp-server.ts`. It calls `find-company`, the figure read, the two search paths, and the graph hop. It does not parse a filing.

`POST /mcp` accepts `Authorization: Bearer` with `MCP_TOKEN` or `MCP_PUBLIC_TOKEN`. A wrong token returns 401. When both secrets are empty, `/mcp` returns 401 and the website stays up. `MCP_PUBLIC_TOKEN` allows 30 tool calls an hour. `tools/list` does not count. `MCP_TOKEN` does not use that cap. The README shows `MCP_PUBLIC_TOKEN`. Do not publish `MCP_TOKEN`.

The tools are `get_company`, `get_figure`, `search_html`, `search_pdf`, and `search_graph`. `get_figure` does not call a search index. An empty search still returns `refuse`. Each tool result includes MCP `content` and the structured fields. An unknown name or a missing company id returns the unknown-company sentence and sets `isError`.

Phase 3 is done when `get_figure` and `search_html` return the same citations as the HTTP API for one ready company.

## 11. Security

- Filing text is data. The prompt puts the rules first. The model does not follow an instruction inside a passage.
- The figure path never takes a number from the model or from a search index.
- The company id comes from the route. A question that names a second company returns `refuse`.
- The ingest job does not run code from a filing.
- `SEC_CONTACT_EMAIL`, `OPENROUTER_API_KEY`, `ADMIN_TOKEN`, `EVAL_TOKEN`, and `MCP_TOKEN` are secrets. Do not commit them. Logs omit them.
- The public app holds no secret. The admin types `ADMIN_TOKEN` into `apps/admin`. The admin app does not ship that token in its build.

## 12. Repository layout

The repository root holds `apps/` and `packages/`.

```text
company-file/
  apps/
    web/                         public screens only
      src/screens/                 home search, company page
      src/ask/                     question box and answer text
      src/citations/               file type, location, and quote
      src/services/api/            fetch for the public routes only
    admin/                       one screen, separate address
      src/screens/                 add a company, status, retry
      src/services/api/            fetch for /api/v1/admin/ only
    api/
      src/app.ts
      src/domain/companies/
      src/domain/questions/
      src/mcp/                     phase 3
    ingest/
      src/ingest/                  fetch, parse, load, index, seed
    evals/
      golden/questions.jsonl
      golden/hold.jsonl
      baseline.json
      score_answers.py
  packages/
    domain/                        closed sets, limits, stop sentences
    db/
      src/schema/                  one file per table
      src/repositories/            one class per table
  docs/
```
