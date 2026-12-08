A production system keeps one fixed list of questions with known right answers. Every change answers that same list. The change is allowed when the scores stay within 2 points of the saved score.

You measure four numbers.

- Recall. The right passage appears in the top 5.
- Precision. The passages in the top 5 are the right ones.
- Citation accuracy. The citation on the answer matches the filing.
- Refusal accuracy. A question the files cannot answer stops, with no citation.

A figure question adds one more check. The returned number matches the stored fact.

You keep the bar in three steps.

1. Write the questions and the right answers before you change search.
2. Run them once on the working system. Save that score. That file is the baseline.
3. Run the same questions on the new code. Fail the change when any score falls by more than 2 points.

A flat score is allowed. A higher score is welcome. You replace the baseline only when you accept the new score on purpose.

The same question can move by a small amount between runs. The 2-point gap allows that movement. A larger drop means the change made the answers worse.

Latency and token count are printed beside the score. They do not decide the merge.

The run must use the code in the change, with the same stored files. This app prints the counts today. The baseline file and the 2-point block are the next step.

## How we implement it

The scorer is `apps/evals/score_answers.py`. The question list is `apps/evals/golden/questions.jsonl`. The pull request job is `.github/workflows/eval.yml`.

The job prints route hits, figure hits, HTML top-5 hits, PDF top-5 hits, median latency, and tokens. It also prints the five scores. A score that falls by more than 0.02 ends the job with an error.

The scorer will print five scores beside those counts. Each score is a share from 0 to 1. Two points on that scale is 0.02.

- Recall is the share of HTML and PDF questions whose expected form and location appear in the top 5.
- Precision is the share of those top 5 citations that match the expected form and location.
- Citation accuracy is the share of HTML and PDF answers whose first citation matches the expected form and location. The answer text for those routes is the first citation quote.
- Refusal accuracy is the share of refuse questions that return "The stored files do not contain the answer." and no citation.
- Figure accuracy is the share of figure questions whose returned value matches the stored fact.

Add `form` and `location` to each HTML line and each PDF line before the first baseline. A missing HTML location means Item 1A. A missing form means 10-K. A PDF line needs a page location. Take that page from a stored annual report.

Add the fact tag to each figure line. The tags are `revenue`, `cash`, `operatingCashFlow`, and `stockBasedCompensation`. A ratio line names both tags that the answer cites.

Change the scorer so it prints the five scores. Compare those scores with `apps/evals/baseline.json`. Stop with an error when any score falls by more than 0.02. When `baseline.json` is missing, print the scores and stop with an error.

After one real staging run, copy the five scores into `baseline.json`. Commit that file. Leave a blocked run out of that file.

A preview is a separate API Worker for the pull request. The job deploys that Worker. It reads the staging database and the staging vector index. It does not start the ingest container or the daily check. Set `API_ORIGIN` to that Worker. When the pull request closes, delete the Worker.

The question list has 52 lines. The hourly cap is 30. The job sends `EVAL_TOKEN` so the cap does not stop the run. The preview also needs `OPENROUTER_API_KEY`. Set both as GitHub Actions secrets. Do not log them.

When the pull request changes a SQL file, score it after the merge. The preview reads the staging database, and the new column is not there yet.

Keep median latency and the token count in the print. Leave them out of `baseline.json`.

Do not add a judge model. The checks compare a stored value, a form, and a location.

Replace `baseline.json` only in a change that accepts a new score.

After one green run, mark the Eval check as required on `develop`. Until you do that, a failed job does not block the merge.

At the reranker stage, run the same questions with the current order and with the reranker. Publish both prints. The gate stays the 2-point drop.
