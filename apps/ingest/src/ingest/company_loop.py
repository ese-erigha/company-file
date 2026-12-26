from dataclasses import dataclass

from ingest.apply_filing import StoredChunk, chunks_from_html, chunks_from_pdf
from ingest.closed_sets import CompanyStatus, Form
from ingest.companyfacts import FactDraft, parse_companyfacts
from ingest.html_items import parse_html_items, visible_text
from ingest.pdf_pages import PdfPage, parse_pdf_bytes


@dataclass(frozen=True)
class CompanyFiles:
    company_id: str
    ten_k_html: str
    ten_q_html: str
    ars_pdf: bytes | None
    companyfacts: dict[str, object]
    filing_date: str


@dataclass(frozen=True)
class IngestResult:
    company_id: str
    status: str
    failure_reason: str
    facts: tuple[FactDraft, ...]
    chunks: tuple[StoredChunk, ...]


def ingest_companies(companies: list[CompanyFiles]) -> list[IngestResult]:
    results: list[IngestResult] = []
    for company in companies:
        try:
            results.append(ingest_one(company))
        except Exception as error:  # noqa: BLE001
            # One bad company must not stop the loop.
            results.append(
                IngestResult(company.company_id, CompanyStatus.failed, str(error), (), ())
            )
    return results


def ingest_one(company: CompanyFiles) -> IngestResult:
    if company.ars_pdf is None:
        return IngestResult(
            company.company_id,
            CompanyStatus.failed,
            "The annual report PDF is missing.",
            (),
            (),
        )
    if company.ten_k_html.strip() == "" or company.ten_q_html.strip() == "":
        return IngestResult(
            company.company_id, CompanyStatus.failed, "A filing HTML file is missing.", (), ()
        )
    facts = tuple(parse_companyfacts(company.companyfacts))
    ten_k = chunks_from_html(
        company.company_id,
        Form.ten_k,
        company.filing_date,
        parse_html_items(company.ten_k_html, Form.ten_k),
    )
    ten_q = chunks_from_html(
        company.company_id,
        Form.ten_q,
        company.filing_date,
        parse_html_items(company.ten_q_html, Form.ten_q),
    )
    pages = chunks_from_pdf(
        company.company_id, company.filing_date, annual_report_pages(company.ars_pdf)
    )
    return IngestResult(
        company.company_id, CompanyStatus.ready, "", facts, (*ten_k, *ten_q, *pages)
    )


def annual_report_pages(data: bytes) -> list[PdfPage]:
    if data.startswith(b"%PDF"):
        return parse_pdf_bytes(data)
    text = visible_text(data.decode("utf-8", errors="replace"))
    if text == "":
        return []
    pages: list[PdfPage] = []
    start = 0
    location = 1
    while start < len(text) and location <= 8:
        pages.append(PdfPage(location=str(location), text=text[start : start + 3000]))
        start += 3000
        location += 1
    return pages
