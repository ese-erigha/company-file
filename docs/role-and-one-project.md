# AI engineer, forward deployed engineer, and one project

This note records job duties from public posts, then one project that a portfolio can build. A portfolio cannot sit inside a customer office. The posts still ask for that. The project covers the duties a public demo can show.

## AI engineer

Public applied-AI posts describe the same job in different words.

- Accenture Federal Services asks for agent workflows, retrieval over mission data, chunking, metadata, retrieval metrics, latency, cost, traces, and a safe fallback. The post is dated 2026-10-16.
- Lumbra says about 60 percent of the time is building agents, retrieval, and tools. About 25 percent is eval sets, graders, and failure analysis.
- Monte Carlo asks for an eval set from real cases, a regression suite, traces, and a cost and latency budget.
- bunch runs a document extraction pipeline in fund operations. The post asks for agents, human review when money is involved, and a record of accuracy, latency, and cost.

A comment on r/AI_Agents, dated 2026-09-23, describes the repo a reviewer trusts. The eval set comes from real failures. The README shows a before-and-after pass rate. The run records latency, the cost of a successful task, and the failure rate of each step. The model does not do work a query can do. The README names what failed.

## Forward deployed engineer

A forward deployed engineer ships a workflow on a customer system and leaves the team able to run it.

- The OpenAI forward deployed post says you own discovery, scope, design, build, and production rollout. Success is adoption and eval feedback that changes the product.
- The Anthropic forward deployed post says you build production apps on the customer side. The artifacts it names are MCP servers, sub-agents, and agent skills.
- The Palantir forward deployed AI post says you take a workflow to production. It asks for real business problems, not an academic benchmark.
- A post on r/ForwardDeployedOps, dated 2026-07-06, says the handoff is the product. Leave a runbook, an eval set, and a rule for three cases. The cases are safe to answer, must refuse, and needs a person.

## What one project has to show

The posts overlap on seven duties.

- A person can finish a real task in the product.
- The inputs are messy and arrive in more than one file type.
- Figures come from a structured source. Prose comes from retrieved text.
- Every claim has a citation the person can open.
- The system refuses when the files do not contain the answer.
- A command prints a score from a hand-built test. The resume quotes that score.
- A short runbook says what failed, what the system refuses, and how to run the test again.

Travel, a private customer dataset, and a live adoption metric are outside a solo portfolio. Do not invent them.

## The one project

Build a company packet. A person types a public company name and asks a free question. The answer comes from three public EDGAR files for that company.

- JSON from the companyfacts API. This holds the financial tags.
- HTML for the 10-K and the 10-Q. This holds Item 1A and Item 7.
- PDF for the glossy annual report. Since 2023-01-11, a company that sends shareholders a glossy annual report must file that report on EDGAR as a PDF. The form is ARS, or exhibit EX-99 inside an ARS. The EDGAR filer manual still says most other PDFs are unofficial copies of an HTML file. Use the ARS PDF. Do not treat a courtesy copy of the 10-K as a second source.

Use 15 companies that have all three files. When a company has no ARS PDF, say so and stop.

## What the person does

1. The app opens on a company search. The files are already stored.
2. The person asks any question in their own words.
3. A figure question reads the JSON tag. The model does not choose the number.
4. A prose question searches the HTML section. Keyword search and semantic search both run. The filter is the company, the form, and the item.
5. A question about the glossy report searches the ARS PDF. The citation is the page and the quote.
6. When the JSON value and the PDF text disagree, show both. Do not pick a winner.
7. When no file contains the answer, the app says so.

Each answer shows the file type, the location, and the quote. A hiring manager can open that location.

## How you check it

Write the questions before you tune the search. Tag each question with the file that holds the answer. Include questions that must refuse.

Run one command. It prints three counts.

- JSON. How many figure questions returned the stored value.
- HTML. How many prose questions placed the correct passage in the top 5.
- PDF. How many ARS questions placed the correct page quote in the top 5.

The same run records the median latency and the cost of a successful answer. Commit the output. Quote it in the README. When you change a parser, run the command again.

The README also holds the runbook. It lists the refuse cases, the disagree case, and the command. That file is the handoff a forward deployed role asks you to leave behind.
