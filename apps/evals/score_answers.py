"""Score one company. Prints the hit counts and the five accuracy scores."""

import argparse
import json
import os
import sys
import time
import urllib.error
import urllib.request
from decimal import Decimal
from pathlib import Path

from closed_sets import Form, Route

ROOT = Path(__file__).resolve().parent
QUESTIONS_PATH = ROOT / "golden" / "questions.jsonl"
BASELINE_PATH = ROOT / "baseline.json"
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


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--responses", default="")
    parser.add_argument("--baseline", default="")
    args = parser.parse_args(argv)
    questions = load_questions(QUESTIONS_PATH)
    if args.responses != "":
        answers = load_answers(Path(args.responses))
        latencies = [latency_of(answer) for answer in answers]
    else:
        origin = os.environ.get("API_ORIGIN", "").rstrip("/")
        if origin == "":
            print("Set API_ORIGIN to the staging API.", file=sys.stderr)
            raise SystemExit(1)
        company_id = os.environ.get("COMPANY_ID", "microsoft")
        answers, latencies = ask_api(origin, company_id, questions)
    text, scores = report(questions, answers, latencies)
    print(text)
    baseline_path = Path(args.baseline) if args.baseline != "" else BASELINE_PATH
    raise SystemExit(gate(scores, baseline_path))


def report(
    questions: list[Question], answers: list[Answer], latencies: list[int]
) -> tuple[str, Scores]:
    by_id = {str(answer.get("id", "")): answer for answer in answers}
    route_hits = 0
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
    for question in questions:
        missing: dict[str, object] = {}
        answer = by_id.get(question["id"], missing)
        route = str(answer.get("route", ""))
        citations = citations_of(answer)
        top = citations[:TOP_PASSAGES]
        if route == question["route"]:
            route_hits += 1
        if question["route"] == Route.figure:
            figure_questions += 1
            if route == Route.figure:
                figure_hits += 1
            if figure_matches(question, answer):
                figure_value_hits += 1
        if question["route"] == Route.html:
            html_questions += 1
            if passage_in(top, question):
                html_hits += 1
        if question["route"] == Route.pdf:
            pdf_questions += 1
            if passage_in(top, question):
                pdf_hits += 1
        if question["route"] in (Route.html, Route.pdf):
            passage_questions += 1
            matched = [citation for citation in top if passage_matches(citation, question)]
            precise += len(matched)
            returned += len(top)
            if passage_in(top, question):
                recall_hits += 1
            if len(citations) > 0 and passage_matches(citations[0], question):
                cited_hits += 1
        if question["route"] == Route.graph:
            graph_questions += 1
            locations = {citation.get("location") for citation in top}
            if "Item 1" in locations and "Item 1A" in locations:
                graph_hits += 1
        if question["route"] == Route.refuse:
            refusal_questions += 1
            if refusal_matches(answer):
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
        "tokens 0",
        *(f"{name} {scores[name]:.3f}" for name in SCORE_NAMES),
    ]
    return "\n".join(lines), scores


def gate(scores: Scores, baseline_path: Path) -> int:
    if not baseline_path.exists():
        print(
            "baseline.json is missing. Copy the five scores into it after one real run.",
            file=sys.stderr,
        )
        return 1
    baseline = load_baseline(baseline_path)
    failed = failing_scores(scores, baseline)
    for name in failed:
        base = baseline.get(name)
        score = scores.get(name, 0.0)
        print(f"{name} fell from {base} to {score:.3f}", file=sys.stderr)
    return 1 if len(failed) > 0 else 0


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
    parsed: object = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(parsed, dict):
        return {}
    scores: Scores = {}
    for name in SCORE_NAMES:
        value = parsed.get(name)
        if isinstance(value, bool) or not isinstance(value, int | float):
            continue
        scores[name] = float(value)
    return scores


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


def refusal_matches(answer: Answer) -> bool:
    return (
        str(answer.get("route", "")) == Route.refuse
        and str(answer.get("answer", "")) == REFUSE_SENTENCE
        and len(citations_of(answer)) == 0
    )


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
        route, answer_text, citations = post_question(origin, company_id, question["question"])
        elapsed = int((time.perf_counter() - started) * 1000)
        latencies.append(elapsed)
        answer_row = {
            "id": question["id"],
            "route": route,
            "answer": answer_text,
            "citations": citations,
            "latencyMs": elapsed,
        }
        answers.append(answer_row)
    return answers, latencies


def post_question(
    origin: str, company_id: str, question: str
) -> tuple[str, str, list[dict[str, str]]]:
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
            return "error", "", []
        if isinstance(body, dict) and isinstance(body.get("route"), str):
            return str(body["route"]), answer_text(body), citations_of(body)
        return "error", "", []
    if not isinstance(body, dict):
        return "error", "", []
    route = body.get("route")
    return (
        (str(route) if isinstance(route, str) else "error"),
        answer_text(body),
        citations_of(body),
    )


def answer_text(body: dict[str, object]) -> str:
    value = body.get("answer")
    return value if isinstance(value, str) else ""


def load_questions(path: Path) -> list[Question]:
    rows: list[Question] = []
    for line in path.read_text(encoding="utf-8").splitlines():
        if line.strip() == "":
            continue
        parsed = json.loads(line)
        if isinstance(parsed, dict):
            rows.append({key: str(value) for key, value in parsed.items()})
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
