import json
from pathlib import Path

import pytest

from closed_sets import FileType, Form, Route
from score_answers import Answer, main, report

QUESTIONS = [
    {"id": "revenue", "question": "How much did they take in last year?", "route": Route.figure},
    {"id": "risk", "question": "What risks does the company face?", "route": Route.html},
    {"id": "glossy", "question": "What does the glossy report say?", "route": Route.pdf},
    {"id": "weather", "question": "What is the weather today?", "route": Route.refuse},
]

ANSWERS: list[Answer] = [
    {
        "id": "revenue",
        "route": Route.figure,
        "citations": [{"fileType": FileType.json, "form": Form.ten_k}],
    },
    {
        "id": "risk",
        "route": Route.html,
        "citations": [{"fileType": FileType.html, "form": Form.ten_k, "location": "Item 1A"}],
    },
    {
        "id": "glossy",
        "route": Route.pdf,
        "citations": [{"fileType": FileType.pdf, "form": Form.ars, "location": "1"}],
    },
    {"id": "weather", "route": Route.refuse, "citations": []},
]


def test_when_every_answer_matches_then_the_report_counts_each_hit() -> None:
    text = report(QUESTIONS, ANSWERS, [10, 30, 20, 40])

    assert "route hits 4 of 4" in text
    assert "figure hits 1 of 1" in text
    assert "html top-5 hits 1 of 1" in text
    assert "pdf top-5 hits 1 of 1" in text
    assert "median latency 25 ms" in text
    assert "tokens 0" in text
    assert "$" not in text


def test_when_a_figure_question_is_on_the_wrong_route_then_it_is_a_figure_miss() -> None:
    first = dict(ANSWERS[0])
    first["route"] = Route.html
    wrong = [first, *ANSWERS[1:]]

    text = report(QUESTIONS, wrong, [0, 0, 0, 0])

    assert "figure hits 0 of 1" in text
    assert "route hits 3 of 4" in text


def test_when_responses_are_passed_then_the_command_prints_the_counts(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    path = tmp_path / "responses.jsonl"
    path.write_text("\n".join(scored_row(answer) for answer in ANSWERS), encoding="utf-8")

    main(["--responses", str(path)])

    text = capsys.readouterr().out
    assert "route hits 4 of 4" in text
    assert "tokens 0" in text


def scored_row(answer: Answer) -> str:
    row = dict(answer)
    row["latencyMs"] = 10
    return json.dumps(row)
