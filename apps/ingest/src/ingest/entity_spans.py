"""Keep a name only when the passage contains that exact span."""

from ingest.closed_sets import EntityType


class Span:
    def __init__(self, name: str, entity_type: str) -> None:
        self.name = name
        self.entity_type = entity_type


def keep_exact_spans(text: str, proposals: list[Span]) -> list[Span]:
    kept: list[Span] = []
    for proposal in proposals:
        name = proposal.name.strip()
        if name == "" or name not in text:
            continue
        if proposal.entity_type not in (
            EntityType.product,
            EntityType.segment,
            EntityType.subsidiary,
            EntityType.officer,
        ):
            continue
        kept.append(Span(name, proposal.entity_type))
    return kept


def propose_spans(_text: str) -> list[Span]:
    """The container calls the name finder here. Tests pass proposals in directly."""
    return []
