# Tech spec: Company File

This file explains the app in plain language. Read it before any build work. [prd.md](prd.md) is the live spec. [architecture.md](architecture.md) owns the design.

## 1. What the app does

A person types the name of a public US company and asks a question in their own words. Company File answers from three files that company already filed with the SEC. The SEC is the US agency that keeps those filings.

Every claim shows three things.

- The file type. That is JSON, HTML, or PDF.
- The location. That is a financial tag, a section name, or a page number.
- A quote from that place.

The person can open the filing and check the quote. The app does not invent a number. When the files do not contain the answer, the app says so.

The files are already stored before the person asks. The browser does not download a filing.

## 2. The three files

Each ready company has all three. A company that lacks one is marked failed, and the app stops for that name.

- **The number file.** JSON from the SEC companyfacts feed. It holds tagged figures such as revenue, cash, operating cash flow, and stock-based compensation. The tag system is called XBRL. The model never chooses the number.
- **The official report.** HTML for the latest annual report (Form 10-K) and the latest quarterly report (Form 10-Q). The 10-K keeps three sections. Item 1 describes the business. Item 1A describes the risks. Item 7 explains the numbers in prose. The 10-Q keeps Item 2, which explains the quarter, and Item 1A when that item exists. Item 1 of a 10-Q is the financial statements, so the parser skips it.
- **The glossy report.** A PDF the company sends to shareholders. The SEC form is ARS. A citation is a page and a quote. A courtesy PDF of the 10-K is not a second source.

A private company, such as Stripe, has no annual filing. A search for that name stops.

## 3. What the person does

1. The home screen opens on a search box. The names of ready companies are on the screen. No answer is on the screen.
2. The person types a common name, such as Apple, or the legal name, or clicks a ready name. One match opens the company page. Two matches stay on the home screen until the person picks one.
3. The person types a question, or clicks an example. A question over 1,000 characters is rejected. A visitor over 30 questions in an hour is rejected. The whole site over 200 questions in that hour is rejected.
4. The app returns a short answer, the file type, the form, the filing date, the location, and the quote.

The three example questions are:

- What was revenue in the latest annual period?
- What risks does Item 1A describe?
- What does the glossy annual report say about the year?

A later phase adds one more kind of question. It asks how a business named in Item 1 connects to a risk in Item 1A, or to a page in the glossy report.

## 4. Before anyone asks

An admin adds a company in `apps/admin`. That app has its own address. The public site does not contain it. The page asks for a legal name and a common name, and the admin types the admin token. The API saves the company as `pending` and starts a background job. The admin can close the page. The job keeps running.

The public site does not start that job. A search for an unknown name, such as Stripe, stops.

The job walks the pending and failed companies one at a time. It stays at or under 10 SEC requests per second.

For one company, the job does this.

1. It resolves the legal name to the SEC company number, the CIK.
2. It downloads the number file, the latest 10-K, the latest 10-Q, and the glossy PDF.
3. It cuts the 10-K into Item 1, Item 1A, and Item 7. It cuts the 10-Q into Item 2, and Item 1A when that item exists. It skips Item 1 of a 10-Q. A table stays whole. A parser does this cut. No model does this cut.
4. It cuts the PDF into pages. One page is one passage. A page with no text layer is skipped and named in the job log. No vision model reads that page.
5. It stores the four figures in a table. Each figure is marked annual or quarterly, and it keeps the form and the filing date. One query path exists per figure. The other XBRL tags stay out.
6. It stores each HTML section and each PDF page as a passage. A passage is a chunk. Each chunk records the company, the file type, the form, the date, the location, and a link back to the filing.
7. It indexes those passages twice.
   - Keyword search stores the words. The method is BM25.
   - Semantic search sends each passage to `mongodb/voyage-4` through OpenRouter. That model returns a list of numbers. Passages with a similar meaning get similar numbers. The figures are not sent to this model.
8. On success, it replaces the old facts and passages for that company and marks the company ready.
9. On a missing file or an error, it marks that company failed, stores the reason, and continues with the next name.

A second run of the same filing writes the same rows. It does not add a second copy.

The job does not watch every company at the SEC. Once a day it checks only the companies already stored. When the latest 10-K or the latest glossy report is newer than the stored filing, it loads that company again.

## 5. After the person asks

A semantic router picks one path before any search. It sends the question to `mongodb/voyage-4`, the same embedding model that indexes passages. It compares that result with example questions stored for each path. "How much did they take in last year?" sits near the revenue examples, so the path is figure, even though the question never says "revenue."

The nearest path wins when the match is strong enough. A weak match returns the refuse sentence. The person is not forced into the nearest path. The answer model does not choose the path. The route examples are written before anyone tunes the threshold.

- **Figure.** The question is nearest to the stored-number examples, including stock-based compensation as a share of revenue. Code reads the table. A 4-digit year selects that year. No year selects the newest annual fact. A year with no row returns the refuse sentence. Code does the division when the question asks for the share. The passage indexes stay idle. `anthropic/claude-haiku-5.5` writes one sentence around that stored value. It does not choose the value or the period.
- **HTML.** The question is nearest to the narrative examples, including narrative about a number. Hybrid search runs on the HTML passages for that company only.
- **PDF.** The question is nearest to the glossy-report examples. Hybrid search runs on the PDF pages for that company only.
- **Refuse.** The question is nearest to the stop examples, such as a comparison with a second company, or the match is too weak, or a figure path finds no stored fact, or a search finds nothing. The answer is "The stored files do not contain the answer." No invented number.

The router call embeds the question only. It does not search the filing passages. A figure question still does not touch those indexes.

The answer model receives only the tool result. Filing text is data. The model does not follow an instruction hidden inside a passage. Thinking stays off, so the model does not spend tokens on a choice the tool result already made.

When the stored number and the glossy report state different numbers for the same period, the answer shows both quotes. The model does not pick a winner.

## 6. Hybrid search

Hybrid search is the prose path. It runs for an HTML question and for a PDF question. It does not run for a figure.

Two searches run on the same passages.

- **Keyword search** looks for the words in the question. "Item 1A" and "risk" pull the risk section when those words are in the text.
- **Semantic search** looks for meaning. The question also goes to `mongodb/voyage-4`. The app compares that list of numbers with the lists stored at ingest. A passage can match even when it says "uncertainties" and the question says "risks."

Then the app keeps one company and one file type. An HTML question searches every stored HTML section for that company. It does not require the words "Item 1A." A PDF question does not search the 10-K. The citation still names the section, the form, and the filing date.

A passage that appears in both lists keeps the better rank. The answer model receives at most 5 passages. It writes the sentence from those passages. The quote on the screen is text from one of those passages.

A direct question uses this path. "What risks does Item 1A describe?" is a direct question. The risk section already contains the answer, so keyword search and semantic search are enough.

## 7. The graph hop

### What Graph RAG is

Graph RAG is a search that can take one extra step. Ordinary search returns the passages that look like the question. A graph returns a second passage because the two passages share a name, even when the second passage never uses the words in the question.

The pieces work together. Search finds the start. The graph walks from that start to the linked passage. The model writes the sentence from both passages. The graph does not replace search.

A cookbook shows the difference. This example is not a filing.

- Page 4 says "The house salad uses the house dressing."
- Page 12 says "The house dressing is olive oil, lemon, and salt." Page 12 never says "salad."
- The question is "What is in the house salad?"

Ordinary search finds page 4, because that page says "house salad." Page 4 does not list the ingredients. The ingredients are on page 12.

Graph RAG stores two names, house salad and house dressing, and a link between them. Search still opens page 4. The graph then walks one step along "house dressing" and opens page 12. The answer can say the salad is olive oil, lemon, and salt, and it can show both pages.

A question that only needs page 4, such as "Which dressing does the house salad use?", stays on ordinary search. The link is already on that page.

### How Company File uses it

The graph arrives in phase 4. It answers one kind of question that hybrid search handles poorly.

The question is "What risk does Item 1A state for the business Item 1 describes?"

Item 1 names the business, for example a product or a segment. Item 1A states the risk under that same printed name. Item 1A often does not repeat the words "the business Item 1 describes." A search on the question words can land on Item 1, or on a general risk list, and miss the passage that ties the two together.

The hop works like this.

1. During ingest, a local name finder reads each passage. The model is a GLiNER checkpoint. OpenRouter does not host it. It may keep a product, a segment, a subsidiary, or an officer. It stores the name only when the passage contains those exact characters.
2. The person asks the link question.
3. Hybrid search finds the start passage, usually the Item 1 passage that names the business.
4. The app reads the exact name on that passage.
5. It walks one step to another section, or to a glossy-report page, in the same company. The names match when they are the same characters, or when the longer name contains the shorter name as a whole word. "Apple" matches "Apple Inc." in that company. The same pair does not match in another company.
6. The answer cites both places, each with the form and the filing date. The person can read the name in Item 1 and the risk in Item 1A.

One step is the limit. The walk stays inside that company. A question that names a second company still stops, and no edge is walked. The number table stays off the graph. Revenue still comes from the figure path.

When no second passage contains that name, the app uses the refuse sentence.

## 8. Which tool does which job

- **Cut the HTML and the PDF.** A parser. No model.
- **Read the four figures.** Code over the number file. No model.
- **Pick figure, HTML, PDF, or refuse.** A semantic router. `mongodb/voyage-4` compares the question with example questions for each path. The answer model does not pick the path.
- **Match a paraphrase in a filing.** `mongodb/voyage-4` through OpenRouter. Once at ingest for each passage. Once more when a prose question searches those passages.
- **Write the sentence.** `anthropic/claude-haiku-5.5` through OpenRouter. Only after a tool result exists.
- **Copy an exact name for the graph.** A local GLiNER checkpoint, in phase 4.
- **Reorder a list that already contains the right passage.** Not in the first build. Phase 5 may call `mongodb/rerank-3` through OpenRouter, and only after a printed test shows the right passage in the wrong order.
- **Score the answers.** Exact checks. No judge model.

One OpenRouter key covers the hosted calls. The key is `OPENROUTER_API_KEY`.

## 9. The phases, as a workflow

Ship them in order.

### Phase 1. One company answers

The admin adds one company in `apps/admin`. A person can then do all of this.

1. Search that company and open its page.
2. Ask for revenue and see the stored value, the period, the tag, and the filing link.
3. Ask for the Item 1A risks and see a quote from that section.
4. Ask what the glossy report says and see a page and a quote.
5. Ask something the files do not contain and see the refuse sentence.
6. Search a private name, such as Stripe, and see a clear stop.

A test command prints a route count and three passage counts for that company. How many questions took the expected path. How many figure questions returned the stored value. A figure question on the wrong path counts as a miss. How many prose questions placed the correct passage in the top 5. How many glossy-report questions placed the correct page quote in the top 5. The lines include paraphrases such as "How much did they take in last year?" and they are written before anyone tunes the search. The command also prints the median latency and the token count.

### Phase 2. The full list

The admin adds the rest of the names in `apps/admin`. About 15 companies. Each row ends ready, or failed with a reason. One bad company does not stop the loop. That app shows the reason, and retry starts the job again.

Once a day, the job checks those companies for a newer annual report or glossy report and loads only the companies that changed.

The test file grows to about 50 questions, including questions that must refuse. The README quotes the printed counts, lists the refuse cases, lists the disagree case, and names the command that prints the score again.

### Phase 3. The same answers, for a program

A program with a token can resolve a name, read one figure, search the HTML, and search the PDF. The results match the website. The website gains no new screen. The program does not parse a filing.

### Phase 4. The link question

Ingest also records exact names. Inside one company, a shorter name matches a longer name when the longer name contains it as a whole word. A person can ask "What risk does Item 1A state for the business Item 1 describes?" and receive two quotes that share that name. The test command adds a fourth count. How many link questions placed the second passage in the top 5. Those questions are written before the hop is tuned.

### Phase 5. Only after a printed gap

Two changes wait for evidence.

- A reranker, when the correct passage is already in the list and the order is wrong. Publish the count before the change and after it.
- FinanceBench, only after the hand-built test file is stable. Publish the number that run prints.

## 10. What the app will not do

- It will not score layoffs, runway, or a job offer.
- It will not start a download when a visitor searches an unknown name.
- It will not let the model write a database query over the raw number file.
- It will not walk from one company to another.
- It will not read a PDF page that has no text layer.
- It will not accept a question over 1,000 characters, more than 30 questions an hour from one visitor, or more than 200 questions an hour from the whole site.
