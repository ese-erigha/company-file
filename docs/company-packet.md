# Company packet

This file is the original brief. [prd.md](prd.md) is the live spec. When the two disagree, follow the PRD.

The app name is Company File. The GitHub repository name is `company-file`. Create that repository. Put `apps/` and `packages/` at its root. Do not nest a second `company-file` folder inside it.

A person types a public company name and asks a free question. The app answers from files already stored for that company. Each claim shows the file type, the location, and a quote.

The corpus is 15 US companies. Each company must have all three files below. When a company lacks one file, the app says so and stops. A private company, such as Stripe, has no annual filing. The app stops there too.

The three files are:

- JSON from the SEC companyfacts API. It holds the tagged financial figures. The tag set is XBRL.
- HTML for the latest 10-K and 10-Q. The 10-K sections are Item 1, Item 1A, and Item 7. The 10-Q sections are Item 2, and Item 1A when that item exists. Item 1 of a 10-Q is skipped.
- PDF for the glossy annual report. The EDGAR form is ARS. Since 2023-01-11, that glossy report is filed as a PDF. A courtesy PDF of the 10-K is not a second source.

The 15 companies live in one database table. A row holds the legal name, the common name, the CIK, and a status such as ready or failed. Search matches either name. There is no poll of every new filing. The SEC cap is 10 requests per second, and these companies file a few times a year. A visitor asks at most 30 questions an hour. The whole site answers at most 200 questions in that hour. A question is at most 1,000 characters.

## What the person does

1. The app opens on a search box. No answer is on the screen.
2. The person types a company and lands on that company page.
3. The person types any question, or clicks an example.
4. The app returns a short answer, the file type, the form, the filing date, the location, and the quote.

A figure question returns the stored value, the period, the tag, and the filing link. A prose question returns a quote from the HTML section. A question about the glossy report returns a page and a quote from the ARS PDF.

When the JSON value and the PDF text disagree, the app shows both. It does not pick a winner. When no file contains the answer, the app says so.

## User stories

Each story is one result a person can see.

- As a person, I want to search a company name and open its page.
- As a person, I want to type my own question about that one company.
- As a person, I want to click an example and see the answer.
- As a person, I want the revenue answer to show the value, the period, the tag, and the filing link.
- As a person, I want the risk answer to quote Item 1A and link to that section.
- As a person, I want the glossy-report answer to quote one page of the ARS PDF.
- As a person, I want both numbers when the JSON value and the PDF text disagree.
- As a person, I want a clear stop when the company is private or unknown.
- As a person, I want a clear refusal when the stored files do not contain the answer.
- As a person, I want the home page to show only companies with status ready.

## Skills this project covers

Claim a skill below only after the eval command prints a count for it. The posts named in `role-and-one-project.md` ask for these duties.

### AI engineering

- Mixed-file ingest. One company arrives as JSON, HTML, and PDF. Each file has its own parser.
- A figure path that does not use the model. Revenue, cash, cash flow, and stock-based compensation come from stored facts.
- Structure-aware chunks. HTML splits on items and keeps a table whole. PDF splits on pages and skips a page with no text layer.
- Hybrid search. Keyword search and semantic search run together. A filter keeps the company and the file type.
- Grounded answers. Every claim has a file type, a location, and a quote. An empty retrieval refuses.
- A router with four outcomes in version 1. The outcomes are figure, HTML, PDF, and refuse. Phase 4 adds `graph` for one hop inside the company.
- An eval you can re-run. The golden file scores the route, figures, HTML top 5, PDF top 5, latency, and tokens. A figure question on the wrong route counts as a figure miss. Phase 4 also scores the graph hop in the top 5. The graph matches a shorter name to a longer name inside one company when the longer name contains it as a whole word.
- A recorded limit. Version 1 has no reranker. Add a reranker only when a test shows a rank error.

### Forward deployed engineering

- A scoped workflow. The task is one question about one public company. The success measure is the three printed counts.
- A messy packet. JSON, HTML, and an ARS PDF stand in for the files a customer hands over.
- Failure isolation. One bad company is marked failed. The command continues with the next row.
- A rate limit. Ingest stays at or under 10 SEC requests per second and sends a User-Agent. A visitor stays at or under 30 questions an hour. The whole site stays at or under 200 questions in that hour.
- A disagree rule. When a fact and the PDF disagree, the answer shows both and does not pick a winner.
- A handoff. The README lists refuse cases, the disagree case, and the command that reprints the score.

### Do not claim

This project does not show work inside a customer office. It does not show travel, a private dataset, or a live adoption number. Do not put those duties on the resume. Claim the MCP server only after phase 3 is done.

## Engineering flow

1. Resolve the company name to a CIK. The CIK is the SEC company number.
2. Download submissions, companyfacts JSON, the HTML filings, and the ARS PDF. Send a User-Agent with a contact email. Stay at or under 10 requests per second.
3. Load a small set of XBRL facts into a database. Write one query per figure. The model never chooses the number.
4. Parse the 10-K into Item 1, Item 1A, and Item 7. Parse the 10-Q into Item 2, and Item 1A when it exists. Skip Item 1 of a 10-Q. Keep each table whole. Split chunks on section boundaries.
5. Parse the ARS PDF from its text layer, one page at a time. When a page has no text layer, say so and skip that page.
6. Index the HTML chunks and the PDF pages twice. One index is keyword search. Keyword search is BM25. The other index is semantic search, which matches a paraphrase. Tag every chunk with CIK, form, date, and location.
7. On a question, pick one path. A figure reads the database. Prose searches the HTML. A glossy-report question searches the PDF. Both search indexes run, then the metadata filter keeps that company and that file.
8. The model writes the sentence from the tool result only.
9. A test command scores the answer. You commit the printed counts.

## Technical direction

Keep one database and two search indexes. Do not add a queue or a second service.

- An admin adds a company. The API saves a `pending` row and starts one Workflow. The Workflow ingests one company, then the next. A failure marks that row and the loop continues. Retry starts the same Workflow. A second ingest of the same filing writes the same rows.
- Once a day, the Workflow checks stored companies for a newer 10-K or ARS. It does not read every EDGAR filer.
- Do not add a queue in version 1. A queue is a second process that stays up. One Workflow is enough. The public page does not wait for the download.
- Figures stay in the database. Do not embed XBRL facts for search.
- HTML search and PDF search share the keyword index and the semantic index. The filter is the file type.
- Add a reranker only after a test shows the right passage in the list but in the wrong order.
- Phase 4 adds one graph hop inside the company. Item 1 names a business. The hop finds the Item 1A risk, or the ARS page, that contains that same name. One edge. No edge leaves the company. A fact stays off the graph.
- Record the median latency and the cost of a successful answer in the same test run.

The test has about 50 questions you write before you tune search. Tag each question with the file that holds the answer. Include questions that must refuse.

The command prints three counts.

- JSON. How many figure questions returned the stored value.
- HTML. How many prose questions placed the correct passage in the top 5.
- PDF. How many ARS questions placed the correct page quote in the top 5.

Commit that output. Quote it in the README. The README also lists the refuse cases, the disagree case, and the command to run the test again.

## Directory

The browser talks only to the API. The API decides, then calls a repository. The ingest Workflow fetches and parses. The eval command prints the score. Shared tables and the closed sets live in packages.

```text
company-file/
  apps/
    web/                         public screens only
      src/
        screens/                 home search, company page
        ask/                     question box and answer text
        citations/               file type, location, and quote
        services/api/            fetch for the public routes only
    admin/                       its own address
      src/
        screens/                 add a company, status, retry
        services/api/            fetch for /api/v1/admin/ only
    api/                         one process, no queue
      src/
        app.ts                   mounts routes and holds no rules
        domain/
          companies/             resolve a name to a CIK
            companies.controller.ts
            companies.schema.ts
            usecases/
              find-company.usecase.ts
          questions/             pick a path and write the answer
            questions.controller.ts
            questions.schema.ts
            usecases/
              route-question.usecase.ts
              answer-question.usecase.ts
        mcp/                       phase 3, same tools as the answer path
          mcp-server.ts
    ingest/                      a command that walks the company list
      src/ingest/
        fetch_company.py         submissions, JSON, HTML, ARS PDF
        parse_html.py            items and whole tables
        parse_pdf.py             one PDF page at a time
        load_facts.py            XBRL tags into the database
        index_chunks.py          keyword index and semantic index
        ingest_company.py        walks pending and failed rows
        companies.seed           legal name, then common name
    evals/
      golden/                    about 50 questions with the right file
      src/evals/
        score_answers.py         prints the three counts
  packages/
    domain/                      form names, file types, and limits
    db/
      src/schema/                tables, one file per table
      src/repositories/          one class per table
        company.repository.ts
        fact.repository.ts
        chunk.repository.ts
```

Read a question from the top down.

- `apps/web` draws the search box, the answer, and the quote. It calls only the public company routes. It does not parse a filing.
- `apps/admin` is a separate app at its own address. It adds a company, lists every status, and retries a failed row. It calls only `/api/v1/admin/`.
- `apps/api` chooses JSON, HTML, or PDF. A controller parses the request and calls one use case.
- `apps/ingest` is not a server. The Workflow walks the company table one row at a time. A newer 10-K or ARS sets that row to `pending` and starts the Workflow again.
- `apps/evals` reads the golden questions and prints the JSON, HTML, and PDF counts.
- `packages/db` owns the tables. The API and the ingest Workflow both use it. A figure query lives on `fact.repository.ts`.
- `packages/domain` owns the names you compare, such as the form ARS and the file type PDF. Apps do not copy those names.

## Implementer notes

Company File is a new GitHub repository named `company-file`. The repository root is the `company-file/` tree below. [prd.md](prd.md) is the live spec.

### Do not build

- A layoff score, a runway number, a health score, or a job-offer verdict.
- A poll of all EDGAR filings, a queue, or a worker that stays running.
- A reranker before a test shows a rank error, or open text-to-SQL over raw XBRL.
- A graph hop before phase 4, a second hop, or an edge from one company to another.
- A courtesy PDF of the 10-K. The only PDF is the ARS.
- FinanceBench before the golden file is stable.
- The MCP server before phase 3. Phase 3 exposes the tools. It does not add a new answer path.

### Closed sets

Put each set in `packages/domain`. Compare the members. Do not compare a raw string in app code.

- File type: `json`, `html`, `pdf`.
- Form: `10-K`, `10-Q`, `ARS`.
- Company status: `pending`, `ready`, `failed`.
- Route: `figure`, `html`, `pdf`, `refuse`, and, in phase 4, `graph`.
- Figure tags: revenue, cash, operating cash flow, and stock-based compensation.

Compute stock-based compensation divided by revenue in code from the two facts. The model does not divide.

### Tables

Timestamps are epoch milliseconds. The caller sets them. The database sets no default.

- Company: id, legal name, common name, CIK, status, failure reason, updated at.
- Fact: id, company id, tag, period, kind, unit, value, form, filing date, archive URL.
- Chunk: id, company id, file type, form, filing date, location, text, archive URL.

A fact is not a chunk. Location is an item name for HTML and a page number for PDF. One repository method writes one kind of change. Do not pass a whole bag of fields into one update.

### Ingest

The admin app adds a company. The form has a legal name and a common name. The API inserts a missing legal name as `pending` and starts the ingest Workflow. It does not hardcode the 15 names.

1. Select rows with status `pending` or `failed`.
2. Ingest one row, then the next. Stay at or under 10 requests per second.
3. Send a User-Agent with the product name and a contact email.
4. When the ARS PDF is missing, set `failed`, store the reason, and continue.
5. On a successful run, replace the facts and chunks for that company, then set `ready`.
6. A second run of the same filing writes the same rows.
7. On an exception, set `failed`, store the reason, and continue.

Once a day, check stored companies. When the latest 10-K or ARS is new, set that row to `pending` and start the Workflow again.

### Answer path

`find-company` returns the row, or a not-found error when the name is unknown. A status other than `ready` returns a clear stop message.

`route-question` embeds the question and returns the nearest route. The examples include paraphrases. A weak score returns `refuse`.

- Use `figure` when the question is nearest to a stored-figure example. A 4-digit year selects that year. No year selects the newest annual fact. A missing year returns `refuse`. The model does not pick the period.
- Use `html` when the question is nearest to a narrative example, including narrative about a stored figure.
- Use `pdf` when the question is nearest to a glossy-report example.
- Use `refuse` when the question is nearest to a second-company example, when the score is weak, or when the stored tags cannot supply a requested figure.

Then:

1. `figure` reads one fact. The model receives that value.
2. `html` runs keyword search and semantic search, then filters to that company and to HTML. The search covers every stored HTML section.
3. `pdf` does the same with the PDF filter. The citation shows the form, the filing date, and the page.
4. An empty result returns `refuse`. The text says the files do not contain the answer.
5. When a fact and the PDF state different numbers for the same period, return both citations. Do not pick a winner.
6. The model writes the sentence from the tool result only.

### HTTP

The prefix is `/api/v1`. JSON fields are camelCase. An error body is `{ "error": { "code", "message" } }`.

- `GET /api/v1/companies?name=` matches the legal name or the common name. One match returns that company. Two matches return both. No match returns 404.
- `POST /api/v1/companies/:id/questions` accepts `{ "question" }` and returns the answer, the route, and the citations. A question over 1,000 characters returns 400. Question 31 in an hour returns 429.

A controller parses the request and calls one use case. It does not query the database. The web calls fetch only inside `services/api/http-client.ts`.

### Screens

- Home: a search box and the ready company names.
- Company: a question box, three example questions, the answer, and the citations.

Use these example questions.

- What was revenue in the latest annual period?
- What risks does Item 1A describe?
- What does the glossy annual report say about the year?

### Eval

`golden/questions.jsonl` has one object per line. Write the lines before you tune search. Aim for about 50 lines. Include refuse cases.

Each line has the company name, the question, the route, and either the expected value or the expected quote and location.

`score_answers.py` calls the answer path. It prints the route hit count, the figure hit count, the HTML top-5 count, and the PDF top-5 count. A figure question on the wrong route counts as a figure miss. It also prints the median latency and the token count of a successful answer. Compute a dollar cost only when a model price is set. Do not invent a price.

Commit the command output. The README quotes those lines. It also lists the refuse cases, the disagree case, and the command.

### Tests that must exist

- A missing ARS sets the row to `failed`, and the command continues with the next row.
- A figure question does not call the search index.
- An empty search returns `refuse` and no invented number.
- A second run of the same filing does not duplicate facts or chunks.

### Phases

Ship phase 1 before phase 2. Ship phase 2 before phase 3. Ship phase 3 before phase 4. Phase 5 starts only when a printed test shows the gap it names.

Phase 1. One company answers.

1. Closed sets in `packages/domain`.
2. Tables and repositories in `packages/db`.
3. Ingest through `load_facts` for one seed name.
4. HTML parse and both indexes.
5. PDF parse into the same indexes.
6. The two API routes.
7. The two screens.
8. The eval command on that one company.

Phase 1 is done when that company answers a figure question, an HTML question, and a PDF question. Each answer has a citation. An unknown name returns a clear stop. A question with no passage refuses. The eval command prints the three counts.

Phase 2. The full list and the handoff.

1. Add the rest of the companies in `apps/admin`.
2. Each row ends `ready` or `failed` with a reason.
3. Extend the golden file to about 50 lines across the ready companies.
4. Quote the eval output in the README. List the refuse cases, the disagree case, and the command.

Phase 3. The MCP server.

The server lives in `apps/api/src/mcp/`. It calls the same use cases as the HTTP routes. It does not parse filings and it does not add a route.

Expose these tools.

- `get_company` resolves a name to the row.
- `get_figure` returns one stored fact.
- `search_html` returns HTML citations for that company.
- `search_pdf` returns ARS page citations for that company.
- `search_graph` returns the hop citations for that company.

A tool request includes a token. A missing token gets a refusal. A figure tool does not call the search index. Empty search still returns `refuse`.

Phase 3 is done when a client can call `get_figure` and `search_html` for one ready company and receive the same citations as the HTTP API.

Phase 4. One graph hop inside the company.

The question is "What risk does Item 1A state for the business Item 1 describes?"

1. Store an entity only when the chunk contains that exact name. The types are product, segment, subsidiary, and officer.
2. Hybrid search finds the Item 1 passage. Walk one edge to the Item 1A chunk, or the ARS page, whose name matches inside that company. A shorter name matches a longer name when the longer name contains it as a whole word. Do not match across companies.
3. Cite both passages. An empty hop returns `refuse`. A second company returns `refuse`.
4. Write the graph golden lines before you tune the hop. The command prints the graph top-5 count.

Phase 5. Only when a test shows the gap.

- Add a reranker when the right passage is in the list but in the wrong order. Publish the count before and after.
- Add FinanceBench only after the golden file is stable. Publish the number that run prints.
