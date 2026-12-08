from ingest.closed_sets import EntityType
from ingest.entity_spans import Span, keep_exact_spans, propose_spans


def test_when_the_name_is_not_in_the_passage_then_the_span_is_dropped() -> None:
    text = "Apple sells devices."
    kept = keep_exact_spans(text, [Span("Apple Inc.", EntityType.product)])

    assert kept == []


def test_when_the_passage_contains_the_name_then_the_span_is_kept() -> None:
    text = "Apple Inc. sells devices."
    kept = keep_exact_spans(text, [Span("Apple Inc.", EntityType.product)])

    assert len(kept) == 1
    assert kept[0].name == "Apple Inc."
    assert kept[0].entity_type == EntityType.product


def test_when_the_passage_is_blank_then_no_span_is_proposed() -> None:
    assert propose_spans("   ") == []
