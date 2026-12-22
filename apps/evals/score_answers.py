"""Score one company. Prints the hit counts and the five accuracy scores."""

import argparse
import hashlib
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from decimal import Decimal
from pathlib import Path

from closed_sets import Form, Model, Route

ROOT = Path(__file__).resolve().parent
QUESTIONS_PATH = ROOT / "golden" / "questions.jsonl"
HOLD_PATH = ROOT / "golden" / "hold.jsonl"
BASELINE_PATH = ROOT / "baseline.json"
REPORT_PATH = ROOT / "report.json"
TOP_PASSAGES = 5
DROP_LIMIT = Decimal("0.02")
REFUSE_SENTENCE = "The stored files do not contain the answer."
EVAL_HEADER = "x-eval-token"
SCORE_NAMES = (
    "recall",
    "precision",
    "citationAccuracy",
    "refusalAccuracy",
    "figureAccuracy",
)

Question = dict[str, str]
Answer = dict[str, object]
Scores = dict[str, float]
Row = dict[str, object]


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--responses", default="")
    parser.add_argument("--baseline", default="")
    parser.add_argument("--report", default="")
    parser.add_argument("--no-gate", action="store_true")
    args = parser.parse_args(argv)
    company_id = os.environ.get("COMPANY_ID", "microsoft")
    questions = load_questions(QUESTIONS_PATH, company_id)
    if os.environ.get("EVAL_SET", "") == "hold":
        questions = load_questions(HOLD_PATH, company_id)
    if args.responses != "":
        answers = load_answers(Path(args.responses))
        latencies = [latency_of(answer) for answer in answers]
    else:
        origin = os.environ.get("API_ORIGIN", "").rstrip("/")
        if origin == "":
            print("Set API_ORIGIN to the staging API.", file=sys.stderr)
            raise SystemExit(1)
        answers, latencies = ask_api(origin, company_id, questions)
    rows = question_rows(questions, answers)
    text, scores = report(questions, answers, latencies)
    print(text)
    versions = current_versions(company_id)
    report_path = Path(args.report) if args.report != "" else REPORT_PATH
    baseline_path = Path(args.baseline) if args.baseline != "" else BASELINE_PATH
    write_report(report_path, scores, versions, rows, [])
    if args.no_gate:
        raise SystemExit(0)
    raise SystemExit(gate(scores, versions, rows, baseline_path, report_path))


def report(
    questions: list[Question], answers: list[Answer], latencies: list[int]
) -> tuple[str, Scores]:
    by_id = {str(answer.get("id", "")): answer for answer in answers}
    rows = question_rows(questions, answers)
    route_hits = sum(1 for row in rows if row["routePass"] is True)
    figure_questions = 0
    figure_hits = 0
    html_questions = 0
    html_hits = 0
    pdf_questions = 0
    pdf_hits = 0
    recall_hits = 0
    passage_questions = 0
    precise = 0
    returned = 0
    cited_hits = 0
    refusal_hits = 0
    refusal_questions = 0
    figure_value_hits = 0
    graph_questions = 0
    graph_hits = 0
    for question, row in zip(questions, rows, strict=True):
        missing: dict[str, object] = {}
        answer = by_id.get(question["id"], missing)
        citations = citations_of(answer)
        top = citations[:TOP_PASSAGES]
        if question["route"] == Route.figure:
            figure_questions += 1
            if str(answer.get("route", "")) == Route.figure:
                figure_hits += 1
            if row["pathPass"] is True:
                figure_value_hits += 1
        if question["route"] == Route.html:
            html_questions += 1
            if row["pathPass"] is True:
                html_hits += 1
        if question["route"] == Route.pdf:
            pdf_questions += 1
            if row["pathPass"] is True:
                pdf_hits += 1
        if question["route"] in (Route.html, Route.pdf):
            passage_questions += 1
            matched = [citation for citation in top if passage_matches(citation, question)]
            precise += len(matched)
            returned += len(top)
            if row["pathPass"] is True:
                recall_hits += 1
            if row["hitAt1"] == 1.0:
                cited_hits += 1
        if question["route"] == Route.graph:
            graph_questions += 1
            if row["pathPass"] is True:
                graph_hits += 1
        if question["route"] == Route.refuse:
            refusal_questions += 1
            if row["pathPass"] is True:
                refusal_hits += 1
    scores = {
        "recall": share(recall_hits, passage_questions),
        "precision": share(precise, returned),
        "citationAccuracy": share(cited_hits, passage_questions),
        "refusalAccuracy": share(refusal_hits, refusal_questions),
        "figureAccuracy": share(figure_value_hits, figure_questions),
    }
    lines = [
        f"route hits {route_hits} of {len(questions)}",
        f"figure hits {figure_hits} of {figure_questions}",
        f"html top-5 hits {html_hits} of {html_questions}",
        f"pdf top-5 hits {pdf_hits} of {pdf_questions}",
        f"graph top-5 hits {graph_hits} of {graph_questions}",
        f"median latency {median(latencies)} ms",
        f"tokens {token_sum(answers)}",
        f"sentence hits {sentence_hits(questions, answers)} of {sentence_total(questions)}",
        *(f"{name} {scores[name]:.3f}" for name in SCORE_NAMES),
    ]
    return "\n".join(lines), scores


def gate(
    scores: Scores,
    versions: dict[str, str],
    rows: list[Row],
    baseline_path: Path,
    report_path: Path,
) -> int:
    if not baseline_path.exists():
        print(
            "baseline.json is missing. Copy the five scores into it after one real run.",
            file=sys.stderr,
        )
        return 1
    parsed = read_baseline(baseline_path)
    mismatch = version_mismatch(versions, baseline_versions(parsed))
    if mismatch != "":
        print(mismatch, file=sys.stderr)
        return 1
    baseline_rows = baseline_questions(parsed)
    flips = pass_to_fail(rows, baseline_rows)
    write_report(report_path, scores, versions, rows, flips)
    print_flips(flips)
    baseline = average_scores(parsed)
    failed = failing_scores(scores, baseline)
    for name in failed:
        base = baseline.get(name)
        score = scores.get(name, 0.0)
        print(f"{name} fell from {base} to {score:.3f}", file=sys.stderr)
    if len(flips) > 0 or len(failed) > 0:
        return 1
    return 0


def failing_scores(scores: Scores, baseline: Scores) -> list[str]:
    failed: list[str] = []
    for name in SCORE_NAMES:
        base = baseline.get(name)
        score = scores.get(name)
        if base is None or score is None:
            failed.append(name)
            continue
        if Decimal(str(base)) - Decimal(str(score)) > DROP_LIMIT:
            failed.append(name)
    return failed


def load_baseline(path: Path) -> Scores:
    return average_scores(read_baseline(path))


def read_baseline(path: Path) -> dict[str, object]:
    parsed: object = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(parsed, dict):
        return {}
    baseline: dict[str, object] = {}
    for key, value in parsed.items():
        if isinstance(key, str):
            baseline[key] = value
    return baseline


def average_scores(parsed: dict[str, object]) -> Scores:
    source: object = parsed.get("scores", parsed)
    if not isinstance(source, dict):
        return {}
    scores: Scores = {}
    for name in SCORE_NAMES:
        value = source.get(name)
        if isinstance(value, bool) or not isinstance(value, int | float):
            continue
        scores[name] = float(value)
    return scores


def baseline_versions(parsed: dict[str, object]) -> dict[str, str]:
    raw = parsed.get("versions")
    if not isinstance(raw, dict):
        return {}
    versions: dict[str, str] = {}
    for key, value in raw.items():
        if isinstance(key, str) and isinstance(value, str):
            versions[key] = value
    return versions


def baseline_questions(parsed: dict[str, object]) -> list[Row]:
    raw = parsed.get("questions")
    if not isinstance(raw, list):
        return []
    rows: list[Row] = []
    for item in raw:
        if isinstance(item, dict):
            row: Row = {}
            for key, value in item.items():
                if isinstance(key, str):
                    row[key] = value
            rows.append(row)
    return rows


def current_versions(company_id: str) -> dict[str, str]:
    digest = hashlib.sha256(QUESTIONS_PATH.read_bytes()).hexdigest()
    return {
        "goldenHash": digest,
        "answerModelId": Model.answer,
        "embeddingModelId": Model.embedding,
        "rerankModelId": Model.rerank,
        "companyId": company_id,
    }


def version_mismatch(current: dict[str, str], saved: dict[str, str]) -> str:
    if len(saved) == 0:
        return ""
    for name, value in current.items():
        if saved.get(name) != value:
            return f"The baseline {name} does not match this run."
    return ""


def question_rows(questions: list[Question], answers: list[Answer]) -> list[Row]:
    by_id = {str(answer.get("id", "")): answer for answer in answers}
    rows: list[Row] = []
    for question in questions:
        missing: dict[str, object] = {}
        answer = by_id.get(question["id"], missing)
        rows.append(question_row(question, answer))
    return rows


def question_row(question: Question, answer: Answer) -> Row:
    citations = citations_of(answer)
    top = citations[:TOP_PASSAGES]
    locations = [citation.get("location", "") for citation in citations]
    route_pass = str(answer.get("route", "")) == question["route"]
    path_pass = path_passed(question, answer, top)
    recall_at_5: float | None = None
    hit_at_1: float | None = None
    reciprocal: float | None = None
    if question["route"] in (Route.html, Route.pdf):
        recall_at_5 = 1.0 if path_pass else 0.0
        hit_at_1 = 1.0 if len(citations) > 0 and passage_matches(citations[0], question) else 0.0
        reciprocal = reciprocal_rank(top, question)
    return {
        "id": question["id"],
        "route": str(answer.get("route", "")),
        "locations": locations,
        "answer": str(answer.get("answer", "")),
        "routePass": route_pass,
        "pathPass": path_pass,
        "recallAt5": recall_at_5,
        "hitAt1": hit_at_1,
        "mrr": reciprocal,
    }


def path_passed(question: Question, answer: Answer, top: list[dict[str, str]]) -> bool:
    route = question["route"]
    if route == Route.figure:
        return figure_matches(question, answer)
    if route in (Route.html, Route.pdf):
        return passage_in(top, question)
    if route == Route.graph:
        hop = question.get("hopLocation", "")
        if hop == "":
            return refusal_matches(answer)
        locations = {citation.get("location") for citation in top}
        start = question.get("startLocation", "")
        return start in locations and hop in locations
    if route == Route.refuse:
        return refusal_matches(answer)
    return False


def reciprocal_rank(citations: list[dict[str, str]], question: Question) -> float:
    for index, citation in enumerate(citations, start=1):
        if passage_matches(citation, question):
            return 1 / index
    return 0.0


def pass_to_fail(rows: list[Row], baseline_rows: list[Row]) -> list[Row]:
    saved = {str(row.get("id", "")): row for row in baseline_rows}
    flips: list[Row] = []
    for row in rows:
        previous = saved.get(str(row.get("id", "")))
        if previous is None:
            continue
        route_flip = previous.get("routePass") is True and row.get("routePass") is False
        path_flip = previous.get("pathPass") is True and row.get("pathPass") is False
        if route_flip or path_flip:
            reason = "The question took the wrong route." if route_flip else fail_reason(row)
            flips.append(
                {
                    "id": row.get("id"),
                    "reason": reason,
                    "locations": row.get("locations"),
                    "answer": row.get("answer"),
                }
            )
    return flips


def fail_reason(row: Row) -> str:
    route = str(row.get("route", ""))
    if route == Route.figure:
        return "The stored figure value is missing from the answer."
    if route in (Route.html, Route.pdf):
        return "The golden location is not in the top 5."
    if route == Route.graph:
        return "The graph answer is missing the start location, the hop location, or the refuse sentence."
    if route == Route.refuse:
        return "The refuse sentence or the empty citation list is missing."
    return "The question did not pass."


def print_flips(flips: list[Row]) -> None:
    if len(flips) == 0:
        return
    print("pass-to-fail rows:")
    for row in flips:
        print(f"{row.get('id')}: {row.get('reason')}")
        print(f"locations {row.get('locations')}")
        print(f"answer {row.get('answer')}")


def write_report(
    path: Path,
    scores: Scores,
    versions: dict[str, str],
    rows: list[Row],
    flips: list[Row],
) -> None:
    payload = {
        "scores": scores,
        "versions": versions,
        "questions": rows,
        "passToFail": flips,
    }
    path.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")


def passage_in(citations: list[dict[str, str]], question: Question) -> bool:
    return any(passage_matches(citation, question) for citation in citations)


def passage_matches(citation: dict[str, str], question: Question) -> bool:
    return citation.get("form") == expected_form(question) and citation.get(
        "location"
    ) == expected_location(question)


def expected_form(question: Question) -> str:
    if "form" in question:
        return question["form"]
    if question["route"] == Route.pdf:
        return Form.ars
    return Form.ten_k


def expected_location(question: Question) -> str:
    if "location" in question:
        return question["location"]
    if question["route"] == Route.html:
        return "Item 1A"
    return ""


def figure_matches(question: Question, answer: Answer) -> bool:
    if str(answer.get("route", "")) != Route.figure:
        return False
    tags = [tag for tag in question.get("tag", "").split(",") if tag != ""]
    if len(tags) == 0:
        return False
    text = str(answer.get("answer", ""))
    citations = citations_of(answer)
    for tag in tags:
        value = stored_value(citations, tag)
        if value == "" or value not in text:
            return False
    return True


def stored_value(citations: list[dict[str, str]], tag: str) -> str:
    prefix = f"{tag},"
    for citation in citations:
        location = citation.get("location", "")
        if location != tag and not location.startswith(prefix):
            continue
        value = citation.get("value", "")
        if value == "":
            value = citation.get("quote", "")
        return value
    return ""


def sentence_total(questions: list[Question]) -> int:
    return sum(
        1 for question in questions if question["route"] in (Route.html, Route.pdf, Route.graph)
    )


def sentence_hits(questions: list[Question], answers: list[Answer]) -> int:
    by_id = {str(answer.get("id", "")): answer for answer in answers}
    hits = 0
    for question in questions:
        if question["route"] not in (Route.html, Route.pdf, Route.graph):
            continue
        missing: dict[str, object] = {}
        answer = by_id.get(question["id"], missing)
        if sentence_numbers_held(answer):
            hits += 1
    return hits


def sentence_numbers_held(answer: Answer) -> bool:
    text = str(answer.get("answer", ""))
    quotes = " ".join(citation.get("quote", "") for citation in citations_of(answer))
    for number in re.findall(r"\d[\d,]*\.?\d*", text):
        plain = number.replace(",", "")
        if number not in quotes and plain not in quotes.replace(",", ""):
            return False
    return True


def refusal_matches(answer: Answer) -> bool:
    return (
        str(answer.get("route", "")) == Route.refuse
        and str(answer.get("answer", "")) == REFUSE_SENTENCE
        and len(citations_of(answer)) == 0
    )


def token_sum(answers: list[Answer]) -> int:
    total = 0
    for answer in answers:
        value = answer.get("tokens", 0)
        if isinstance(value, bool) or not isinstance(value, int):
            continue
        total += value
    return total


def share(hits: int, total: int) -> float:
    if total == 0:
        return 0.0
    return hits / total


def ask_api(
    origin: str, company_id: str, questions: list[Question]
) -> tuple[list[Answer], list[int]]:
    answers: list[Answer] = []
    latencies: list[int] = []
    for question in questions:
        started = time.perf_counter()
        route, answer_text, citations, tokens = post_question(
            origin, company_id, question["question"]
        )
        elapsed = int((time.perf_counter() - started) * 1000)
        latencies.append(elapsed)
        answer_row = {
            "id": question["id"],
            "route": route,
            "answer": answer_text,
            "citations": citations,
            "latencyMs": elapsed,
            "tokens": tokens,
        }
        answers.append(answer_row)
    return answers, latencies


def post_question(
    origin: str, company_id: str, question: str
) -> tuple[str, str, list[dict[str, str]], int]:
    url = f"{origin}/api/v1/companies/{company_id}/questions"
    payload = {"question": question}
    encoded = json.dumps(payload).encode("utf-8")
    headers = {
        "Content-Type": "application/json",
        "Accept": "application/json",
        "User-Agent": (
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
            "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
        ),
    }
    token = os.environ.get("EVAL_TOKEN", "").strip()
    if token != "":
        headers[EVAL_HEADER] = token
    request = urllib.request.Request(url, data=encoded, headers=headers, method="POST")
    try:
        with urllib.request.urlopen(request, timeout=60) as response:
            body = json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as error:
        raw = error.read().decode("utf-8")
        try:
            body = json.loads(raw)
        except json.JSONDecodeError:
            return "error", "", [], 0
        if isinstance(body, dict) and isinstance(body.get("route"), str):
            return str(body["route"]), answer_text(body), citations_of(body), token_total(body)
        return "error", "", [], 0
    if not isinstance(body, dict):
        return "error", "", [], 0
    route = body.get("route")
    return (
        (str(route) if isinstance(route, str) else "error"),
        answer_text(body),
        citations_of(body),
        token_total(body),
    )


def token_total(body: dict[str, object]) -> int:
    usage = body.get("usage")
    if not isinstance(usage, dict):
        return 0
    total = 0
    for name in ("inputTokens", "outputTokens"):
        value = usage.get(name)
        if isinstance(value, bool) or not isinstance(value, int):
            continue
        total += value
    return total


def answer_text(body: dict[str, object]) -> str:
    value = body.get("answer")
    return value if isinstance(value, str) else ""


def load_questions(path: Path, company_id: str) -> list[Question]:
    rows: list[Question] = []
    for line in path.read_text(encoding="utf-8").splitlines():
        if line.strip() == "":
            continue
        parsed = json.loads(line)
        if not isinstance(parsed, dict):
            continue
        row = {key: str(value) for key, value in parsed.items()}
        line_company = row.get("companyId", "microsoft")
        if line_company != company_id:
            continue
        rows.append(row)
    return rows


def load_answers(path: Path) -> list[Answer]:
    rows: list[Answer] = []
    for line in path.read_text(encoding="utf-8").splitlines():
        if line.strip() == "":
            continue
        parsed = json.loads(line)
        if isinstance(parsed, dict):
            rows.append(parsed)
    return rows


def citations_of(answer: object) -> list[dict[str, str]]:
    if not isinstance(answer, dict):
        return []
    raw = answer.get("citations")
    if not isinstance(raw, list):
        return []
    citations: list[dict[str, str]] = []
    for item in raw:
        if isinstance(item, dict):
            citations.append({key: str(value) for key, value in item.items()})
    return citations


def latency_of(answer: Answer) -> int:
    value = answer.get("latencyMs", 0)
    if isinstance(value, bool) or not isinstance(value, int):
        return 0
    return value


def median(values: list[int]) -> int:
    if len(values) == 0:
        return 0
    ordered = sorted(values)
    middle = len(ordered) // 2
    if len(ordered) % 2 == 1:
        return ordered[middle]
    return int((ordered[middle - 1] + ordered[middle]) / 2)


if __name__ == "__main__":
    main()
