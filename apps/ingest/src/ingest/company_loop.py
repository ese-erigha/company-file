from dataclasses import dataclass

from ingest.apply_filing import StoredChunk, chunks_from_html, chunks_from_pdf
from ingest.companyfacts import FactDraft, parse_companyfacts
from ingest.html_items import parse_html_items
from ingest.pdf_pages import parse_pdf_bytes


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
            results.append(IngestResult(company.company_id, "failed", str(error), (), ()))
    return results


def ingest_one(company: CompanyFiles) -> IngestResult:
    if company.ars_pdf is None:
        return IngestResult(
            company.company_id,
            "failed",
            "The annual report PDF is missing.",
            (),
            (),
        )
    if company.ten_k_html.strip() == "" or company.ten_q_html.strip() == "":
        return IngestResult(company.company_id, "failed", "A filing HTML file is missing.", (), ())
    facts = tuple(parse_companyfacts(company.companyfacts))
    ten_k = chunks_from_html(
        company.company_id,
        "10-K",
        company.filing_date,
        parse_html_items(company.ten_k_html, "10-K"),
    )
    ten_q = chunks_from_html(
        company.company_id,
        "10-Q",
        company.filing_date,
        parse_html_items(company.ten_q_html, "10-Q"),
    )
    pages = chunks_from_pdf(
        company.company_id, company.filing_date, parse_pdf_bytes(company.ars_pdf)
    )
    return IngestResult(company.company_id, "ready", "", facts, (*ten_k, *ten_q, *pages))
