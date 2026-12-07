from dataclasses import dataclass
from io import BytesIO

from pypdf import PdfReader


@dataclass(frozen=True)
class PdfPage:
    location: str
    text: str


def parse_pdf_pages(page_texts: list[str]) -> list[PdfPage]:
    pages: list[PdfPage] = []
    for index, text in enumerate(page_texts, start=1):
        if text.strip() == "":
            continue
        pages.append(PdfPage(location=str(index), text=text.strip()))
    return pages


def parse_pdf_bytes(data: bytes) -> list[PdfPage]:
    reader = PdfReader(BytesIO(data))
    texts = [(page.extract_text() or "") for page in reader.pages]
    return parse_pdf_pages(texts)
