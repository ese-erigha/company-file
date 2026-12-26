from dataclasses import dataclass, field

from ingest.closed_sets import FileType, Form
from ingest.companyfacts import FactDraft
from ingest.html_items import HtmlChunk
from ingest.pdf_pages import PdfPage


@dataclass(frozen=True)
class StoredFact:
    company_id: str
    fact: FactDraft


@dataclass(frozen=True)
class StoredChunk:
    company_id: str
    file_type: str
    form: str
    filing_date: str
    location: str
    text: str
    archive_url: str = ""


@dataclass
class RowStore:
    facts: list[StoredFact] = field(default_factory=list)
    chunks: list[StoredChunk] = field(default_factory=list)


def apply_filing(
    store: RowStore, company_id: str, facts: list[FactDraft], chunks: list[StoredChunk]
) -> None:
    store.facts = [row for row in store.facts if row.company_id != company_id]
    store.chunks = [row for row in store.chunks if row.company_id != company_id]
    store.facts.extend(StoredFact(company_id, fact) for fact in facts)
    store.chunks.extend(chunks)


def chunks_from_html(
    company_id: str, form: str, filing_date: str, items: list[HtmlChunk]
) -> list[StoredChunk]:
    return [
        StoredChunk(
            company_id=company_id,
            file_type=FileType.html,
            form=form,
            filing_date=filing_date,
            location=item.location,
            text=item.text,
        )
        for item in items
    ]


def chunks_from_pdf(company_id: str, filing_date: str, pages: list[PdfPage]) -> list[StoredChunk]:
    return [
        StoredChunk(
            company_id=company_id,
            file_type=FileType.pdf,
            form=Form.ars,
            filing_date=filing_date,
            location=page.location,
            text=page.text,
        )
        for page in pages
    ]
