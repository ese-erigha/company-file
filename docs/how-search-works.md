# How a question finds an answer

Read this when you want the path from a typed question to the passages on the screen. The code is the source of truth. This note is the short map.

Two choices happen, in order.

1. A switch picks the store. The stores are the number table, the HTML filing, the PDF report, a link between passages, or a stop.
2. A filing store then runs two searches. One search uses the words. One search uses the meaning. The code merges the two lists.

A money question stops after the first choice. It reads a stored number. It does not search passages.

## When each kind of search is used

The kind of search follows the shape of the question.

- Keyword search fits a question that depends on exact words. A form name, a product code, an error code, or "Item 1A" are examples. BM25 ranks passages that contain those words. A paraphrase that uses different words can miss.
- Semantic search fits a question asked in ordinary words. "What could hurt the business?" can match a passage that says "risk factors" and never says "hurt". The question and the passages are embeddings. A rare code can miss, because a code is a string, not a meaning.
- Hybrid search fits the usual document question. A filing, a handbook, or a support article has exact terms and paraphrases. Keyword search and semantic search both run, and the lists are merged. This app uses that pair for HTML and for PDF.
- Graph search fits a question about a link between two passages. The link is a shared name, not the words of the question. One vector search often lands on only one of the two passages. This app does that as one hop inside one company, after the hybrid HTML search.

This app does not run keyword search alone, and it does not run semantic search alone, for a filing question. The semantic comparison that picks the route is a separate step. It compares the question with sample questions. It does not search the filing chunks.

## The switch

This switch is a semantic router. A semantic router picks one path by meaning. It does not pick the path by a word list.

Each path has a few sample questions. The samples live in `packages/domain/src/examples.ts`.

- Figure. "How much did they take in last year?"
- HTML. "What risks does the company face?"
- PDF. "What does the glossy report say?"
- Graph. "What risk does Item 1A state for the business Item 1 describes?"
- Refuse. "What is the weather today?"

A new question arrives. The code turns that question into an embedding. An embedding is a list of numbers that stands for the meaning. The code turns every sample into an embedding with the same model, `mongodb/voyage-4`.

It then scores each sample against the question. The score is cosine. Cosine measures how alike two embeddings are. A score of 1 means the same direction. The sample with the score closest to 1 wins. The question takes the path of that sample.

The closest sample always wins. There is no minimum score. `ROUTE_MIN_SIMILARITY` is empty. The refuse path wins only when a refuse sample is the closest sample.

The code for this comparison is `apps/api/src/domain/questions/usecases/route-question.usecase.ts`.

## What a chunk is

A chunk is one stored passage. The parser builds the chunks before anyone asks a question.

The HTML filing keeps a few named sections.

- A 10-K keeps Item 1, Item 1A, and Item 7.
- A 10-Q keeps Item 2, and Item 1A when that item exists. Item 1 of a 10-Q is skipped.

The PDF is the glossy annual report. One page with text becomes one chunk. The location is the page number. A page with no text is skipped. The stored copy keeps at most 8 pages. Each stored page keeps at most 3,000 characters. Each HTML section keeps at most 12,000 characters.

The original words sit in D1, in the database `company-file-staging-db`, in the table `chunk`, in the column `text`. Each row also stores the company, the file type, the form, the filing date, and the location.

The number table is a different table, `fact`. A fact is not a chunk. A fact has no embedding.

## Keyword search and BM25

Keyword search looks for the words of the question in `chunk.text`.

The table `chunk_fts` is the word index. It stores the words from each chunk and how often they appear. It does not store a rank. A plain look at the table shows an empty `rank`. That empty value is expected.

BM25 is the score for a word query. A rare word that appears in the passage raises the score. SQLite computes that score only while the search runs. Postgres does the same with `ts_rank`. OpenSearch does the same with `_score`. In all three, the index holds the words. The rank appears when the question arrives.

The search also limits the rows by company and by file type. A PDF question does not see HTML rows.

## Meaning search

Each chunk is also embedded with `mongodb/voyage-4`. Those embeddings sit in one vector index, `company-file-staging-chunks`. There is one index for every company and both file types.

Two labels separate the vectors.

- The namespace is the company id. An example is `exxon-mobil`.
- The metadata field `fileType` is `html` or `pdf`.

A PDF route searches that one index with the company namespace and `fileType` equal to `pdf`. An HTML route uses the same index and the same company, with `fileType` equal to `html`. The route picks the label. It does not pick a second index.

## How the two lists become one

HTML, PDF, and graph each run both searches. The code keeps 5 passages.

A passage that appears in both lists keeps the better rank. The lists are then sorted by that rank.

One word rule runs after the merge. When the question contains the word "risk", Item 1A of the 10-K moves to the front.

## One hop by a shared name

Graph RAG in this app is one hop inside one company. The route is chosen first. Hybrid search then picks one start chunk. The name tables supply the other chunks. The merged list is not the answer.

Picture a photo app. Each post is one chunk. A name in a post is an entity. Each time that name appears is a mention.

```text
Post A, the food post: "Lunch at Blue Bottle with Maya."
Post B, the travel post: "Maya flew to Lisbon."

entity
  id: maya
  name: Maya

entity_mention
  mention 1  entity maya  chunk Post A
  mention 2  entity maya  chunk Post B
```

Someone asks what the travel post said about the friend in the food post. The search opens Post A. That post is the start. Its mention points at Maya. The other mention of Maya points at Post B. The answer cites both posts. Post B was found because both posts mention Maya. Exxon Mobil works the same way. Item 1A and Item 1 are the two posts. "natural gas" is Maya.

The question "What risk does Item 1A state for the business Item 1 describes?" is embedded and scored against the samples. The closest sample is a graph sample. The path is graph. That choice uses no database table.

Graph then searches HTML for that company. Keyword search reads `chunk_fts`. The vector search reads `company-file-staging-chunks` with the company namespace and `fileType` equal to `html`. The two lists merge by the better position.

A hardcoded rule then runs. When the file type is HTML and the question contains the letters `risk`, the code finds the `chunk` row whose `location` is `Item 1A` and whose `form` is `10-K`. That row is placed at position 1. The strings `Item 1A` and `10-K` are written in `orderPassages`. They are not read from the question. A risk question that never says "Item 1A" still gets that row first.

Only position 1 is kept from the merged list. Positions 2 and 3 are not copied into the answer.

```text
position  chunk_id              what the row is
1         exxon-mobil:chunk:1   Item 1A, the start, kept
2         exxon-mobil:chunk:3   Item 7, not copied
3         exxon-mobil:chunk:0   Item 1, not copied from this list
```

The code takes `chunk_id` `exxon-mobil:chunk:1` and looks in `entity_mention` for that id. The matching mention points at one `entity` row. That row is the name.

```text
entity
  id:    exxon-mobil:entity:3
  name:  natural gas
  type:  product

entity_mention for the start chunk
  mention:15  entity:3  chunk:1  Item 1A
```

Every other mention of `entity:3` is the hop. Those rows point at other chunks. Item 1 stays because it mentions "natural gas", not because it was position 3. Page 9 was not in the merged list. It is added because it mentions the same entity.

```text
mention:3   entity:3  chunk:0   Item 1, 10-K
mention:35  entity:3  chunk:12  page 9, ARS
```

A shorter name matches a longer name when the longer name contains it as a whole word. "Apple" matches "Apple Inc." The match stays inside one company. When the start chunk has no names, or no other chunk shares one, the answer is "The stored files do not contain the answer."

The client body has three fields. `route` is `graph`. The draft answer is the Item 1A text, cut at 500 characters. The answer model then writes one short sentence from that tool result. A stop skips that call. `citations` is the start chunk, then the hop: Item 1A, Item 1, and page 9. Each citation has the form, the filing date, the location, and a quote.

## How a name is stored

The name finder runs in the ingest container, after the chunk text is cut. The model is `urchade/gliner_large-v2.1`. It reads one passage and proposes spans for four labels: product, segment, subsidiary, and officer. A span must score at least 0.5.

The code keeps a span only when the passage contains those exact characters. A blank name is dropped. A label outside the four types is dropped. The API checks the same rule again before the write.

Two tables hold the result.

- `entity` stores one name for one company: the id, the company, the name, and the type.
- `entity_mention` stores one find of that name: the entity id and the chunk id.

The same name and the same type, ignoring letter case, share one `entity_id`. Each time the finder keeps that name, it writes another mention row. Three finds of "Management" inside JPMorgan Item 7 become `mention:14`, `mention:15`, and `mention:16`. All three point at `jpmorgan:entity:12` and `jpmorgan:chunk:2`. The hop needs only one of those rows.

A name that also appears in a second chunk gets more mention rows. They keep the same `entity_id` and store the other `chunk_id`. A second ingest of the company replaces the old names. A fact never gets an entity row.

## One question, end to end

Open Exxon Mobil. Ask: "What risk does Item 1A state for the business Item 1 describes?"

The path is graph. The HTML search runs. The risk rule sets the start to `exxon-mobil:chunk:1`, Item 1A of the 10-K. `mention:15` on that chunk points at `entity:3`, "natural gas". `mention:3` adds Item 1. `mention:35` adds annual-report page 9.

The screen cites those three passages. The answer text is the Item 1A quote. It ends in the middle of a word when the quote passes 500 characters.

Ask the same question about Microsoft. Item 1 and Item 1A do not share an `entity_id`. The hop is empty. The answer is "The stored files do not contain the answer."

Ask "How much did they take in last year?" The closest sample is a figure sample. The code reads the newest annual revenue from `fact`. No keyword search runs. No vector search runs. No entity table is read.
