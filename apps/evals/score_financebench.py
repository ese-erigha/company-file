"""Score the open FinanceBench questions for companies this app stores."""

import argparse
import json
import os
import re
import sys
from pathlib import Path

from score_answers import REFUSE_SENTENCE, post_question

ROOT = Path(__file__).resolve().parent
QUESTIONS_PATH = ROOT / "financebench" / "questions.jsonl"

Row = dict[str, str]
Answer = dict[str, str]


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--responses", default="")
    args = parser.parse_args(argv)
    rows = load_rows(QUESTIONS_PATH)
    if args.responses != "":
        answers = load_answers(Path(args.responses))
    else:
        origin = os.environ.get("API_ORIGIN", "").rstrip("/")
        if origin == "":
            print("Set API_ORIGIN to the API.", file=sys.stderr)
            raise SystemExit(1)
        answers = ask_api(origin, rows)
    print(report(rows, answers))
    raise SystemExit(0)


def report(rows: list[Row], answers: list[Answer]) -> str:
    by_id = {answer["id"]: answer for answer in answers}
    hits = 0
    refused = 0
    for row in rows:
        answer = by_id.get(row["id"], {})
        text = answer.get("answer", "")
        if text == REFUSE_SENTENCE:
            refused += 1
        if answer_matches(row["answer"], text):
            hits += 1
    total = len(rows)
    accuracy = 0.0 if total == 0 else hits / total
    return "\n".join(
        [
            f"financebench hits {hits} of {total}",
            f"financebench refused {refused} of {total}",
            f"financebench accuracy {accuracy:.3f}",
        ]
    )


def answer_matches(gold: str, answer: str) -> bool:
    gold_numbers = number_set(gold)
    if gold_numbers:
        return gold_numbers <= number_set(answer)
    folded_gold = fold(gold)
    return folded_gold != "" and folded_gold in fold(answer)


def number_set(text: str) -> set[str]:
    cleaned = text.replace(",", "").replace("$", "").replace("%", "")
    numbers = set()
    for token in re.findall(r"\d+(?:\.\d+)?", cleaned):
        numbers.add(canonical(token))
    return numbers


def canonical(token: str) -> str:
    if "." not in token:
        return token
    return token.rstrip("0").rstrip(".")


def fold(text: str) -> str:
    return " ".join(re.findall(r"[a-z0-9]+", text.lower()))


def ask_api(origin: str, rows: list[Row]) -> list[Answer]:
    answers: list[Answer] = []
    for row in rows:
        _route, text, _citations, _tokens = post_question(origin, row["companyId"], row["question"])
        answers.append({"id": row["id"], "answer": text})
    return answers


def load_rows(path: Path) -> list[Row]:
    rows: list[Row] = []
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
            rows.append({key: str(value) for key, value in parsed.items()})
    return rows


if __name__ == "__main__":
    main()
