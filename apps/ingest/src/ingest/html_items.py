import re
from dataclasses import dataclass

ITEM_RE = re.compile(r"(?i)item\s+(\d+[a-z]?)\b")
TAG_RE = re.compile(r"<[^>]+>")
SPACE_RE = re.compile(r"\s+")

KEEP = {
    "10-K": frozenset({"1", "1A", "7"}),
    "10-Q": frozenset({"1A", "2"}),
}


@dataclass(frozen=True)
class HtmlChunk:
    location: str
    text: str


def parse_html_items(html: str, form: str) -> list[HtmlChunk]:
    allowed = KEEP[form]
    matches = list(ITEM_RE.finditer(html))
    chunks: list[HtmlChunk] = []
    for index, match in enumerate(matches):
        item = match.group(1).upper()
        if item not in allowed:
            continue
        end = matches[index + 1].start() if index + 1 < len(matches) else len(html)
        text = visible_text(html[match.start() : end])
        chunks.append(HtmlChunk(location=f"Item {item}", text=text))
    return chunks


def visible_text(html: str) -> str:
    without_tags = TAG_RE.sub(" ", html)
    return SPACE_RE.sub(" ", without_tags).strip()
