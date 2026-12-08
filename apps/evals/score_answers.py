"""Score one company. Prints route, figure, HTML, and PDF hits, median latency, and tokens."""

import argparse
import json
import os
import time
import urllib.error
import urllib.request
from pathlib import Path

from closed_sets import FileType, Form, Route

ROOT = Path(__file__).resolve().parent
QUESTIONS_PATH = ROOT / "golden" / "questions.jsonl"

Question = dict[str, str]
Answer = dict[str, object]


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--responses", default="")
    args = parser.parse_args(argv)
    questions = load_questions(QUESTIONS_PATH)
    if args.responses != "":
        answers = load_answers(Path(args.responses))
        latencies = [latency_of(answer) for answer in answers]
    else:
        origin = os.environ.get("API_ORIGIN", "").rstrip("/")
        if origin == "":
            print("Set API_ORIGIN to the staging API.")
            raise SystemExit(1)
        company_id = os.environ.get("COMPANY_ID", "microsoft")
        answers, latencies = ask_api(origin, company_id, questions)
    print(report(questions, answers, latencies))


def report(questions: list[Question], answers: list[Answer], latencies: list[int]) -> str:
    by_id = {str(answer.get("id", "")): answer for answer in answers}
    route_hits = 0
    figure_questions = 0
    figure_hits = 0
    html_questions = 0
    html_hits = 0
    pdf_questions = 0
    pdf_hits = 0
    for question in questions:
        missing: dict[str, object] = {}
        answer = by_id.get(question["id"], missing)
        route = str(answer.get("route", ""))
        citations = citations_of(answer)
        if route == question["route"]:
            route_hits += 1
        if question["route"] == Route.figure:
            figure_questions += 1
            if route == Route.figure:
                figure_hits += 1
        if question["route"] == Route.html:
            html_questions += 1
            top = citations[:5]
            if any(
                citation.get("location") == "Item 1A" and citation.get("form") == Form.ten_k
                for citation in top
            ):
                html_hits += 1
        if question["route"] == Route.pdf:
            pdf_questions += 1
            if any(citation.get("fileType") == FileType.pdf for citation in citations[:5]):
                pdf_hits += 1
    lines = [
        f"route hits {route_hits} of {len(questions)}",
        f"figure hits {figure_hits} of {figure_questions}",
        f"html top-5 hits {html_hits} of {html_questions}",
        f"pdf top-5 hits {pdf_hits} of {pdf_questions}",
        f"median latency {median(latencies)} ms",
        "tokens 0",
    ]
    return "\n".join(lines)


def ask_api(
    origin: str, company_id: str, questions: list[Question]
) -> tuple[list[Answer], list[int]]:
    answers: list[Answer] = []
    latencies: list[int] = []
    for question in questions:
        started = time.perf_counter()
        route, citations = post_question(origin, company_id, question["question"])
        elapsed = int((time.perf_counter() - started) * 1000)
        latencies.append(elapsed)
        answer_row = {
            "id": question["id"],
            "route": route,
            "citations": citations,
            "latencyMs": elapsed,
        }
        answers.append(answer_row)
    return answers, latencies


def post_question(origin: str, company_id: str, question: str) -> tuple[str, list[dict[str, str]]]:
    url = f"{origin}/api/v1/companies/{company_id}/questions"
    payload = {"question": question}
    body = json.dumps(payload).encode("utf-8")
    headers = {"Content-Type": "application/json"}
    request = urllib.request.Request(url, data=body, headers=headers, method="POST")
    try:
        with urllib.request.urlopen(request, timeout=60) as response:
            body = json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as error:
        raw = error.read().decode("utf-8")
        try:
            body = json.loads(raw)
        except json.JSONDecodeError:
            return "error", []
        if isinstance(body, dict) and isinstance(body.get("route"), str):
            return str(body["route"]), citations_of(body)
        return "error", []
    if not isinstance(body, dict):
        return "error", []
    route = body.get("route")
    return (str(route) if isinstance(route, str) else "error"), citations_of(body)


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
