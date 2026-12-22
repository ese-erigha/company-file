import json
from pathlib import Path

import pytest

from closed_sets import Figure, FileType, Form, Route
from score_answers import (
    REFUSE_SENTENCE,
    Answer,
    current_versions,
    failing_scores,
    main,
    question_rows,
    report,
)

QUESTIONS = [
    {
        "id": "revenue",
        "question": "How much did they take in last year?",
        "route": Route.figure,
        "tag": Figure.revenue,
    },
    {
        "id": "risk",
        "question": "What risks does the company face?",
        "route": Route.html,
        "form": Form.ten_k,
        "location": "Item 1A",
    },
    {
        "id": "glossy",
        "question": "What does the glossy report say?",
        "route": Route.pdf,
        "form": Form.ars,
        "location": "1",
    },
    {"id": "weather", "question": "What is the weather today?", "route": Route.refuse},
]

ANSWERS: list[Answer] = [
    {
        "id": "revenue",
        "route": Route.figure,
        "answer": "Revenue for 2026-06-30 was 10 USD.",
        "citations": [
            {
                "fileType": FileType.json,
                "form": Form.ten_k,
                "location": "revenue, 2026-06-30",
                "value": "10",
            }
        ],
    },
    {
        "id": "risk",
        "route": Route.html,
        "answer": "Competition can reduce sales.",
        "citations": [{"fileType": FileType.html, "form": Form.ten_k, "location": "Item 1A"}],
    },
    {
        "id": "glossy",
        "route": Route.pdf,
        "answer": "The year was strong.",
        "citations": [{"fileType": FileType.pdf, "form": Form.ars, "location": "1"}],
    },
    {"id": "weather", "route": Route.refuse, "answer": REFUSE_SENTENCE, "citations": []},
]

FLAT: dict[str, float] = {
    "recall": 1.0,
    "precision": 1.0,
    "citationAccuracy": 1.0,
    "refusalAccuracy": 1.0,
    "figureAccuracy": 1.0,
}


def test_when_every_answer_matches_then_the_report_counts_each_hit() -> None:
    text, _scores = report(QUESTIONS, ANSWERS, [10, 30, 20, 40])

    assert "route hits 4 of 4" in text
    assert "figure hits 1 of 1" in text
    assert "html top-5 hits 1 of 1" in text
    assert "pdf top-5 hits 1 of 1" in text
    assert "median latency 25 ms" in text
    assert "tokens 0" in text
    assert "recall 1.000" in text
    assert "precision 1.000" in text
    assert "citationAccuracy 1.000" in text
    assert "refusalAccuracy 1.000" in text
    assert "figureAccuracy 1.000" in text
    assert "$" not in text


def test_when_a_figure_question_is_on_the_wrong_route_then_it_is_a_figure_miss() -> None:
    first = dict(ANSWERS[0])
    first["route"] = Route.html
    wrong = [first, *ANSWERS[1:]]

    text, scores = report(QUESTIONS, wrong, [0, 0, 0, 0])

    assert "figure hits 0 of 1" in text
    assert "route hits 3 of 4" in text
    assert scores["figureAccuracy"] == 0.0


def test_when_a_score_drops_by_more_than_the_limit_then_the_gate_fails() -> None:
    low = dict(FLAT)
    low["recall"] = 0.97

    assert failing_scores(low, FLAT) == ["recall"]


def test_when_a_score_drops_by_the_limit_then_the_gate_passes() -> None:
    close = dict(FLAT)
    close["recall"] = 0.98

    assert failing_scores(close, FLAT) == []


def test_when_responses_are_passed_then_the_command_prints_the_counts(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    path = tmp_path / "responses.jsonl"
    path.write_text(golden_responses(), encoding="utf-8")
    missing = tmp_path / "no-baseline.json"
    report_path = tmp_path / "report.json"

    with pytest.raises(SystemExit) as caught:
        main(["--responses", str(path), "--baseline", str(missing), "--report", str(report_path)])

    assert caught.value.code == 1
    captured = capsys.readouterr()
    assert "route hits 4 of 55" in captured.out
    assert "figure hits 1 of 13" in captured.out
    assert "html top-5 hits 1 of 16" in captured.out
    assert "pdf top-5 hits 1 of 12" in captured.out
    assert "tokens 0" in captured.out
    assert "baseline.json is missing" in captured.err


def test_when_the_saved_scores_hold_then_the_command_passes(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    path = tmp_path / "responses.jsonl"
    path.write_text(golden_responses(), encoding="utf-8")
    baseline = tmp_path / "baseline.json"
    saved = {name: 0.0 for name in FLAT}
    baseline.write_text(json.dumps(saved), encoding="utf-8")
    report_path = tmp_path / "report.json"

    with pytest.raises(SystemExit) as caught:
        main(["--responses", str(path), "--baseline", str(baseline), "--report", str(report_path)])

    assert caught.value.code == 0
    assert capsys.readouterr().err == ""
    written = json.loads(report_path.read_text(encoding="utf-8"))
    assert len(written["questions"]) == 55
    assert written["versions"]["companyId"] == "microsoft"


def test_when_every_answer_matches_then_each_question_row_passes() -> None:
    rows = question_rows(QUESTIONS, ANSWERS)

    assert [row["pathPass"] for row in rows] == [True, True, True, True]
    assert rows[1]["recallAt5"] == 1.0
    assert rows[1]["hitAt1"] == 1.0
    assert rows[1]["mrr"] == 1.0


def test_when_an_html_question_misses_the_location_then_the_row_fails() -> None:
    missed = dict(ANSWERS[1])
    missed["citations"] = [{"fileType": FileType.html, "form": Form.ten_k, "location": "Item 7"}]
    answers = [ANSWERS[0], missed, ANSWERS[2], ANSWERS[3]]

    rows = question_rows(QUESTIONS, answers)

    assert rows[1]["pathPass"] is False
    assert rows[1]["recallAt5"] == 0.0
    assert rows[1]["mrr"] == 0.0


def test_when_a_baseline_pass_becomes_a_fail_then_the_command_prints_the_flip(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    path = tmp_path / "responses.jsonl"
    missed = golden_responses().replace('"location": "Item 1A"', '"location": "Item 7"', 1)
    path.write_text(missed, encoding="utf-8")
    baseline = tmp_path / "baseline.json"
    saved = {
        "scores": {name: 0.0 for name in FLAT},
        "versions": current_versions("microsoft"),
        "questions": [
            {"id": "revenue", "pathPass": True},
            {"id": "risk", "pathPass": True},
            {"id": "glossy", "pathPass": True},
            {"id": "weather", "pathPass": True},
        ],
    }
    baseline.write_text(json.dumps(saved), encoding="utf-8")
    report_path = tmp_path / "report.json"

    with pytest.raises(SystemExit) as caught:
        main(["--responses", str(path), "--baseline", str(baseline), "--report", str(report_path)])

    captured = capsys.readouterr()
    written = json.loads(report_path.read_text(encoding="utf-8"))
    assert caught.value.code == 0
    assert "pass-to-fail rows:" in captured.out
    assert "risk: The golden location is not in the top 5." in captured.out
    assert written["passToFail"][0]["id"] == "risk"


def test_when_a_graph_line_has_no_hop_then_the_refuse_sentence_passes() -> None:
    question = {
        "id": "link-risk",
        "question": "What risk does Item 1A state for the business Item 1 describes?",
        "route": Route.graph,
        "startLocation": "Item 1",
        "hopLocation": "",
    }
    answer: Answer = {
        "id": "link-risk",
        "route": Route.refuse,
        "answer": REFUSE_SENTENCE,
        "citations": [],
    }

    rows = question_rows([question], [answer])

    assert rows[0]["pathPass"] is True


def test_when_the_baseline_versions_differ_then_the_command_fails(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    path = tmp_path / "responses.jsonl"
    path.write_text(golden_responses(), encoding="utf-8")
    baseline = tmp_path / "baseline.json"
    versions = current_versions("microsoft")
    versions["companyId"] = "apple"
    saved = {"scores": {name: 0.0 for name in FLAT}, "versions": versions, "questions": []}
    baseline.write_text(json.dumps(saved), encoding="utf-8")
    report_path = tmp_path / "report.json"

    with pytest.raises(SystemExit) as caught:
        main(["--responses", str(path), "--baseline", str(baseline), "--report", str(report_path)])

    assert caught.value.code == 1
    assert "The baseline companyId does not match this run." in capsys.readouterr().err


def golden_responses() -> str:
    rows: list[Answer] = []
    for answer in ANSWERS:
        row = dict(answer)
        if answer["id"] != "glossy":
            rows.append(row)
            continue
        citations = [dict(citation) for citation in answer["citations"]]
        citations[0]["location"] = "3"
        row["citations"] = citations
        rows.append(row)
    return "\n".join(scored_row(row) for row in rows)


def scored_row(answer: Answer) -> str:
    row = dict(answer)
    row["latencyMs"] = 10
    return json.dumps(row)
