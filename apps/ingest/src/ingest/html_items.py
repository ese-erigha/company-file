import re
from dataclasses import dataclass

from ingest.closed_sets import Form

ITEM_RE = re.compile(r"(?i)item\s+(\d+[a-z]?)\b")
TAG_RE = re.compile(r"<[^>]+>")
SPACE_RE = re.compile(r"\s+")
ITEM_ORDER = ("1", "1A", "2", "7")

KEEP = {
    Form.ten_k: frozenset({"1", "1A", "7"}),
    Form.ten_q: frozenset({"1A", "2"}),
}


@dataclass(frozen=True)
class HtmlChunk:
    location: str
    text: str


def parse_html_items(html: str, form: str) -> list[HtmlChunk]:
    allowed = KEEP[form]
    plain = visible_text(html)
    matches = list(ITEM_RE.finditer(plain))
    best: dict[str, str] = {}
    for index, match in enumerate(matches):
        item = match.group(1).upper()
        if item not in allowed:
            continue
        end = matches[index + 1].start() if index + 1 < len(matches) else len(plain)
        text = plain[match.start() : end].strip()
        location = f"Item {item}"
        current = best.get(location)
        if current is None or len(text) > len(current):
            best[location] = text
    return [
        HtmlChunk(f"Item {item}", best[f"Item {item}"])
        for item in ITEM_ORDER
        if f"Item {item}" in best
    ]


def visible_text(html: str) -> str:
    normalized = html.replace("\xa0", " ").replace("&nbsp;", " ").replace("&#160;", " ")
    without_tags = TAG_RE.sub(" ", normalized)
    return SPACE_RE.sub(" ", without_tags).strip()
