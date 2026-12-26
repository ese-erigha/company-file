# Features: Company File

This file lists each feature, its phase, and the check that proves it. [prd.md](prd.md) is the live spec. [architecture.md](architecture.md) owns the design.

## 1. Rules for each feature

- A figure comes from a stored fact. The model does not choose the number.
- Every claim shows the file type, the location, and a quote.
- An empty retrieval returns the refuse sentence and no invented number.
- Version 1 has no reranker. The graph hop arrives in phase 4, and it walks one edge inside one company.
- Write the golden lines for a phase before you tune search for that phase.

## 2. Phase 1: One company answers

- **F-1: Company search.** The home screen shows a search box and the ready names. Search matches the legal name or the common name.
  - An unknown name shows "This company is private or unknown."
  - Two ready matches stay on the home screen until the person picks one.
  - A company that is not `ready` shows the stop, and the question box stays hidden.
- **F-2: Three-file ingest.** An admin adds one company. The Workflow loads companyfacts JSON, the latest 10-K HTML, the latest 10-Q HTML, and the ARS PDF.
  - The page returns before the download finishes.
  - The SEC client stays at or under 10 requests per second and sends the User-Agent.
  - A fact stores `annual` or `quarterly`, the form, and the filing date.
  - A missing ARS sets the row to `failed` with a reason, and the job continues.
  - A second run of the same filing does not duplicate facts or chunks.
- **F-3: Structure-aware chunks.** The 10-K splits on Item 1, Item 1A, and Item 7, and keeps each table whole. The 10-Q splits on Item 2, and on Item 1A when that item exists. Item 1 of a 10-Q is skipped.
  - PDF splits on pages. A page with no text layer is skipped and named in the command output.
  - Each chunk stores the company, the file type, the form, the filing date, the location, and the archive URL.
- **F-4: Figure path.** Revenue, cash, operating cash flow, and stock-based compensation come from fact queries.
  - A question with no year uses the newest `annual` fact. A named year with no row returns `refuse`.
  - The ratio of stock-based compensation to revenue is computed in code.
  - A figure question does not call the keyword index or the passage index.
- **F-5: Hybrid search.** A prose question runs BM25 and semantic search, then filters to that company and to HTML or PDF.
  - The HTML search covers every stored section. The question does not have to name the item.
  - The answer path keeps the top 5 passages. Version 1 does not rerank them.
- **F-6: Cited answer.** The response holds the answer, the route, and the citations.
  - Every citation shows the form and the filing date.
  - A figure citation shows the value, the period, the kind, the tag, and the filing link.
  - An HTML citation quotes the item. A PDF citation quotes the page.
- **F-7: Stop, refuse, and disagree.**
  - An empty search returns `refuse` and the refuse sentence.
  - A question nearest to a second-company example returns `refuse`.
  - A question over 1,000 characters returns `400`. A visitor over 30 questions in an hour returns `429`. The whole site over 200 questions in that hour returns `429`.
  - When a stored fact and a PDF page state different numbers for the same period, the response shows both citations.
- **F-8: Eval command.** `score_answers.py` prints the route hit count, the figure hit count, the HTML top-5 count, the PDF top-5 count, the median latency, and the token count.
  - The golden lines include paraphrases that omit the route word, and they exist before search is tuned.
  - A figure question on the wrong route counts as a figure miss.
  - The command prints no dollar cost while the model price is unset.

## 3. Phase 2: The full list and the handoff

- **F-9: The rest of the list, and the daily check.** The admin adds the remaining companies. Once a day the job checks stored companies for a newer 10-K or ARS and loads only those rows.
  - Each row ends `ready`, or `failed` with a reason.
  - The job does not read every EDGAR filer.
  - Retry in `apps/admin` starts the same job.
- **F-10: Golden file and README.** The golden file grows to about 50 lines across the ready companies, including refuse lines.
  - The README quotes the eval output.
  - The README lists the refuse cases, the disagree case, and the command.

## 4. Phase 3: MCP server

- **F-11: Same tools as the answer path.** `get_company`, `get_figure`, `search_html`, `search_pdf`, and `search_graph` call the existing use cases.
  - A missing token gets a refusal.
  - `get_figure` does not call a search index.
  - For one ready company, `get_figure` and `search_html` match the HTTP citations.

## 5. Phase 4: One graph hop

- **F-12: Entity spans.** Ingest stores a product, segment, subsidiary, or officer only when the chunk contains that exact name. Inside one company, a shorter name matches a longer name when the longer name contains it as a whole word.
- **F-13: Relationship hop.** The question "What risk does Item 1A state for the business Item 1 describes?" cites the Item 1 passage and the Item 1A passage whose names match under that rule.
  - The hop walks one edge, and the edge stays inside the company.
  - "Apple" and "Apple Inc." match in that company. The same pair does not match across companies.
  - An empty hop returns the refuse sentence.
  - A second company still returns `refuse`.
  - The golden graph lines exist before the hop is tuned. The command prints the graph top-5 count.

## 6. Phase 5: Only when a test shows the gap

- **F-14: Reranker.** Add it only when the correct passage is in the list but in the wrong order.
  - Publish the top-5 count before the change and after the change.
- **F-15: FinanceBench.** Add it only after the golden file is stable.
  - Publish the number that run prints.

## 7. Build order

Each step ends with one check.

1. **F-1.**
   - Check: the home list shows a ready company and hides a failed company. Stripe shows the unknown-company sentence.
   - Check: the common name opens the same company as the legal name. Two ready matches wait for a choice.
2. **F-2 and F-3.**
   - Check: one seed company reaches `ready` with annual and quarterly facts, 10-K item chunks, 10-Q Item 2 chunks, and PDF page chunks.
   - Check: a 10-Q contributes no Item 1 chunk.
   - Check: a missing ARS on the next row sets `failed`, and the job still finishes the loop.
   - Check: `apps/admin` returns before that download finishes.
   - Check: `apps/web` has no call to `/api/v1/admin/`.
   - Check: a second run does not add a second copy of a fact or a chunk.
3. **F-4, F-6, and F-7.**
   - Check: "How much did they take in last year?" shows the newest annual value, the period, the tag, the form, the filing date, and the filing link.
   - Check: a named year with no fact returns the refuse sentence.
   - Check: a figure question does not call a passage index.
   - Check: an empty search returns the refuse sentence and no number.
   - Check: a question over 1,000 characters returns `400`, and question 31 in an hour returns `429`.
   - Check: a prepared disagree case shows the JSON citation and the PDF citation.
4. **F-5.**
   - Check: a risk question that never says "Item 1A" still quotes Item 1A from the 10-K.
   - Check: the glossy-report example quotes one ARS page and shows the filing date.
5. **F-8.**
   - Check: the eval command prints the route count and the three passage counts for that company.
   - Check: a figure paraphrase sent to HTML counts as a figure miss.
6. **F-9 and F-10.**
   - Check: every added company is `ready` or `failed` with a reason.
   - Check: a newer stored 10-K starts the job for that company only.
   - Check: the README quotes the eval output and names the command.
7. **F-11.**
   - Check: a client calls `get_figure` and `search_html` for one ready company and receives the HTTP citations.
   - Check: a call without the token returns no citation.
8. **F-12 and F-13.**
   - Check: the Item 1 citation and the Item 1A citation match by a whole-word name inside that company.
   - Check: the same short name in another company adds no edge.
   - Check: a second company returns `refuse` and adds no edge.
9. **F-14 and F-15.**
   - Check: start this step only with the printed gap from the earlier eval. Publish the before count and the after count.
