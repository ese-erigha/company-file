"""Find names in a passage and keep a name only when the passage contains it."""

from typing import cast

from ingest.closed_sets import EntityType

ENTITY_MODEL_ID = "urchade/gliner_large-v2.1"
SPAN_MIN_SCORE = 0.5
LABELS = [
    EntityType.product,
    EntityType.segment,
    EntityType.subsidiary,
    EntityType.officer,
]

_model: object | None = None
_unavailable = False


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
        if proposal.entity_type not in LABELS:
            continue
        kept.append(Span(name, proposal.entity_type))
    return kept


def propose_spans(text: str) -> list[Span]:
    if text.strip() == "":
        return []
    model = _model_or_none()
    if model is None:
        return []
    return _read_spans(model, text)


def load_model() -> object:
    model = _model_or_none()
    if model is None:
        raise RuntimeError("The name finder is not installed.")
    return model


def _model_or_none() -> object | None:
    global _model, _unavailable
    if _model is not None:
        return _model
    if _unavailable:
        return None
    try:
        gliner = __import__("gliner")
    except ImportError:
        _unavailable = True
        return None
    model_cls = getattr(gliner, "GLiNER", None)
    if model_cls is None or not hasattr(model_cls, "from_pretrained"):
        _unavailable = True
        return None
    loaded = cast(object, model_cls.from_pretrained(ENTITY_MODEL_ID))
    _model = loaded
    return loaded


def _read_spans(model: object, text: str) -> list[Span]:
    predict = getattr(model, "predict_entities", None)
    if not callable(predict):
        return []
    raw = cast(object, predict(text, LABELS, threshold=SPAN_MIN_SCORE))
    if not isinstance(raw, list):
        return []
    proposals: list[Span] = []
    for item in raw:
        span = _span_from_item(item)
        if span is not None:
            proposals.append(span)
    return proposals


def _span_from_item(item: object) -> Span | None:
    if not isinstance(item, dict):
        return None
    name = item.get("text")
    label = item.get("label")
    if not isinstance(name, str) or not isinstance(label, str):
        return None
    return Span(name, label)
