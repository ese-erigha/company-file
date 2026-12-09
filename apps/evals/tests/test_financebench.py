from score_financebench import answer_matches, report


def test_when_the_gold_number_is_in_the_answer_then_it_matches() -> None:
    assert answer_matches("$1,577.00", "The amount was 1577.")


def test_when_the_gold_number_is_missing_then_it_does_not_match() -> None:
    assert answer_matches("$1,577.00", "The amount was 1577000000.") is False


def test_when_the_gold_sentence_is_in_the_answer_then_it_matches() -> None:
    gold = "Yes. It decreased."
    assert answer_matches(gold, "Yes. It decreased. See the filing.")


def test_when_one_of_two_answers_matches_then_the_share_is_one_half() -> None:
    text = report(
        [
            {"id": "one", "answer": "$1,577.00"},
            {"id": "two", "answer": "$10.00"},
        ],
        [
            {"id": "one", "answer": "The amount was 1577."},
            {"id": "two", "answer": "The stored files do not contain the answer."},
        ],
    )

    assert "financebench hits 1 of 2" in text
    assert "financebench refused 1 of 2" in text
    assert "financebench accuracy 0.500" in text
