"""Download the three SEC files for one company and return rows the worker can store."""

import json
from collections.abc import Callable
from urllib.request import Request, urlopen

from ingest.apply_filing import StoredChunk, chunks_from_html
from ingest.closed_sets import CompanyStatus, FileType, Form
from ingest.company_loop import CompanyFiles, IngestResult, ingest_one
from ingest.entity_spans import keep_exact_spans, propose_spans
from ingest.html_items import parse_html_items
from ingest.sec_client import SecClient

TICKER_URL = "https://www.sec.gov/files/company_tickers.json"
SUBMISSIONS_URL = "https://data.sec.gov/submissions/CIK{cik}.json"
FACTS_URL = "https://data.sec.gov/api/xbrl/companyfacts/CIK{cik}.json"

MAX_HTML_CHARS = 12000
MAX_PDF_PAGES = 8
MAX_PDF_CHARS = 3000

ParseBody = dict[str, object]


def download_and_parse(
    payload: dict[str, object],
    email: str,
    client: SecClient | None = None,
) -> ParseBody:
    company_id = text_field(payload, "companyId")
    if email.strip() == "":
        return failed(company_id, "SEC_CONTACT_EMAIL is required.")
    sec = client if client is not None else SecClient(email, network_transport(email))
    try:
        return download_with_client(company_id, payload, sec)
    except Exception as error:  # noqa: BLE001
        # A network or parse failure becomes a failed company, not a crash.
        return failed(company_id, str(error)[:500])


def download_with_client(company_id: str, payload: dict[str, object], sec: SecClient) -> ParseBody:
    cik = pad_cik(text_field(payload, "cik"))
    if cik is None:
        tickers = json.loads(sec.get(TICKER_URL))
        if not isinstance(tickers, dict):
            return failed(company_id, "The SEC company list is not a JSON object.")
        cik = cik_for_names(
            tickers, text_field(payload, "legalName"), text_field(payload, "commonName")
        )
    if cik is None:
        return failed(company_id, "The SEC company list has no match for this name.")
    submissions = json.loads(sec.get(SUBMISSIONS_URL.format(cik=cik)))
    recent = recent_filings(submissions)
    ten_k = latest_filing(recent, Form.ten_k)
    ten_q = latest_filing(recent, Form.ten_q)
    ars = latest_filing(recent, Form.ars)
    if ten_k is None or ten_q is None:
        return failed(company_id, "A 10-K or a 10-Q is missing.", cik)
    ten_k_url = archive_url(cik, ten_k["accession"], ten_k["document"])
    ten_q_url = archive_url(cik, ten_q["accession"], ten_q["document"])
    companyfacts = json.loads(sec.get(FACTS_URL.format(cik=cik)))
    if not isinstance(companyfacts, dict):
        return failed(company_id, "The company facts file is not a JSON object.", cik)
    ars_pdf, ars_url, ars_date = download_annual_report(sec, cik, ars)
    result = ingest_one(
        CompanyFiles(
            company_id,
            sec.get(ten_k_url),
            sec.get(ten_q_url),
            ars_pdf,
            companyfacts,
            ten_k["filingDate"],
        )
    )
    result = add_prior_filings(result, sec, cik, recent, ten_k, ten_q)
    return result_body(
        result,
        cik,
        ten_k_url,
        ten_q_url,
        ars_url,
        ten_k["filingDate"],
        ten_q["filingDate"],
        ars_date,
    )


LEGAL_SUFFIXES = frozenset(
    {"inc", "incorporated", "corp", "corporation", "co", "company", "ltd", "limited", "plc", "llc"}
)


def cik_for_names(tickers: dict[str, object], legal_name: str, common_name: str) -> str | None:
    rows = [row for row in tickers.values() if isinstance(row, dict)]
    for name in (legal_name, common_name):
        target = name_tokens(name)
        if target == []:
            continue
        matches: list[str] = []
        for row in rows:
            if name_tokens(str(row.get("title", ""))) != target:
                continue
            cik = pad_cik(row.get("cik_str"))
            if cik is not None and cik not in matches:
                matches.append(cik)
        if len(matches) == 1:
            return matches[0]
    return None


def name_tokens(name: str) -> list[str]:
    cleaned = "".join(char.lower() if char.isalnum() else " " for char in name)
    parts = [part for part in cleaned.split() if part != ""]
    if parts and parts[0] == "the":
        parts = parts[1:]
    while parts and parts[-1] in LEGAL_SUFFIXES:
        parts = parts[:-1]
    return parts


HISTORY_LIMIT = 8


def download_annual_report(
    sec: SecClient, cik: str, ars: dict[str, str] | None
) -> tuple[bytes | None, str, str]:
    if ars is None:
        return None, "", ""
    ars_url = archive_url(cik, ars["accession"], ars["document"])
    ars_pdf = sec.get_bytes(ars_url)
    if not is_annual_report(ars_pdf):
        return None, "", ""
    return ars_pdf, ars_url, ars["filingDate"]


def add_prior_filings(
    result: IngestResult,
    sec: SecClient,
    cik: str,
    recent: dict[str, object],
    ten_k: dict[str, str],
    ten_q: dict[str, str],
) -> IngestResult:
    if result.status != CompanyStatus.ready:
        return result
    extra = [
        *prior_chunks(sec, cik, recent, Form.ten_k, ten_k["filingDate"]),
        *prior_chunks(sec, cik, recent, Form.ten_q, ten_q["filingDate"]),
    ]
    return IngestResult(
        result.company_id,
        result.status,
        result.failure_reason,
        result.facts,
        (*result.chunks, *extra),
    )


def prior_chunks(
    sec: SecClient,
    cik: str,
    recent: dict[str, object],
    form: str,
    latest_date: str,
) -> list[StoredChunk]:
    chunks: list[StoredChunk] = []
    for filing in filings_for_form(recent, form)[1:HISTORY_LIMIT]:
        if filing["filingDate"] == latest_date:
            continue
        url = archive_url(cik, filing["accession"], filing["document"])
        html = sec.get(url)
        parsed = chunks_from_html("", form, filing["filingDate"], parse_html_items(html, form))
        for chunk in parsed:
            chunks.append(
                StoredChunk(
                    company_id=chunk.company_id,
                    file_type=chunk.file_type,
                    form=chunk.form,
                    filing_date=chunk.filing_date,
                    location=chunk.location,
                    text=chunk.text,
                    archive_url=url,
                )
            )
    return chunks


def filings_for_form(recent: dict[str, object], form: str) -> list[dict[str, str]]:
    forms = recent.get("form")
    accessions = recent.get("accessionNumber")
    documents = recent.get("primaryDocument")
    dates = recent.get("filingDate")
    if not isinstance(forms, list) or not isinstance(accessions, list):
        return []
    if not isinstance(documents, list) or not isinstance(dates, list):
        return []
    rows: list[dict[str, str]] = []
    for index, name in enumerate(forms):
        if (
            name != form
            or index >= len(accessions)
            or index >= len(documents)
            or index >= len(dates)
        ):
            continue
        rows.append(
            {
                "accession": str(accessions[index]),
                "document": str(documents[index]),
                "filingDate": str(dates[index]),
            }
        )
    rows.sort(key=lambda row: row["filingDate"], reverse=True)
    return rows


def latest_filing(recent: dict[str, object], form: str) -> dict[str, str] | None:
    forms = recent.get("form")
    accessions = recent.get("accessionNumber")
    documents = recent.get("primaryDocument")
    dates = recent.get("filingDate")
    if not isinstance(forms, list) or not isinstance(accessions, list):
        return None
    if not isinstance(documents, list) or not isinstance(dates, list):
        return None
    best: dict[str, str] | None = None
    for index, name in enumerate(forms):
        if (
            name != form
            or index >= len(accessions)
            or index >= len(documents)
            or index >= len(dates)
        ):
            continue
        filing_date = str(dates[index])
        if best is None or filing_date > best["filingDate"]:
            best = {
                "accession": str(accessions[index]),
                "document": str(documents[index]),
                "filingDate": filing_date,
            }
    return best


def archive_url(cik: str, accession: str, document: str) -> str:
    bare = str(int(cik))
    accession_id = accession.replace("-", "")
    return f"https://www.sec.gov/Archives/edgar/data/{bare}/{accession_id}/{document}"


def result_body(
    result: IngestResult,
    cik: str,
    ten_k_url: str,
    ten_q_url: str,
    ars_url: str,
    ten_k_date: str,
    ten_q_date: str,
    ars_date: str,
) -> ParseBody:
    if result.status != CompanyStatus.ready:
        return failed(result.company_id, result.failure_reason, cik)
    facts: list[dict[str, str]] = []
    for draft in result.facts:
        fact = {
            "tag": draft.tag,
            "period": draft.period,
            "kind": draft.kind,
            "unit": draft.unit,
            "value": draft.value,
            "form": draft.form,
            "filingDate": draft.filing_date,
            "archiveUrl": ten_q_url if draft.form == Form.ten_q else ten_k_url,
        }
        facts.append(fact)
    chunks: list[dict[str, str]] = []
    pdf_count = 0
    for chunk in result.chunks:
        if chunk.file_type == FileType.pdf:
            if pdf_count >= MAX_PDF_PAGES:
                continue
            pdf_count += 1
            text = chunk.text[:MAX_PDF_CHARS]
            filing_date = chunk.filing_date if chunk.filing_date != "" else ars_date
            url = chunk.archive_url if chunk.archive_url != "" else ars_url
        elif chunk.form == Form.ten_q:
            text = chunk.text[:MAX_HTML_CHARS]
            filing_date = chunk.filing_date if chunk.filing_date != "" else ten_q_date
            url = chunk.archive_url if chunk.archive_url != "" else ten_q_url
        else:
            text = chunk.text[:MAX_HTML_CHARS]
            filing_date = chunk.filing_date if chunk.filing_date != "" else ten_k_date
            url = chunk.archive_url if chunk.archive_url != "" else ten_k_url
        passage = {
            "fileType": chunk.file_type,
            "form": chunk.form,
            "filingDate": filing_date,
            "location": chunk.location,
            "text": text,
            "archiveUrl": url,
        }
        chunks.append(passage)
    entities: list[dict[str, object]] = []
    for index, passage in enumerate(chunks):
        text = str(passage["text"])
        for span in keep_exact_spans(text, propose_spans(text)):
            entities.append({"chunkIndex": index, "name": span.name, "type": span.entity_type})
    return {
        "ok": True,
        "failureReason": "",
        "cik": cik,
        "facts": facts,
        "chunks": chunks,
        "entities": entities,
    }


def network_transport(email: str) -> Callable[[str], bytes]:
    user_agent = f"Company File {email}"

    def transport(url: str) -> bytes:
        headers = {
            "User-Agent": user_agent,
            "Accept": "application/json,text/html,application/pdf,*/*",
        }
        request = Request(url, headers=headers)
        with urlopen(request, timeout=120) as response:
            data = response.read()
        if not isinstance(data, bytes):
            raise TypeError("The SEC response was not bytes.")
        return data

    return transport


def failed(company_id: str, reason: str, cik: str = "") -> ParseBody:
    return {
        "ok": False,
        "failureReason": reason,
        "cik": cik,
        "facts": [],
        "chunks": [],
        "entities": [],
    }


def recent_filings(submissions: object) -> dict[str, object]:
    if not isinstance(submissions, dict):
        return {}
    filings = submissions.get("filings")
    if not isinstance(filings, dict):
        return {}
    recent = filings.get("recent")
    if not isinstance(recent, dict):
        return {}
    return recent


def text_field(payload: dict[str, object], name: str) -> str:
    value = payload.get(name)
    if isinstance(value, str):
        return value
    return ""


def is_annual_report(data: bytes) -> bool:
    if data.startswith(b"%PDF"):
        return True
    head = data[:200].lstrip().lower()
    return head.startswith(b"<") or b"<html" in head


def pad_cik(value: object) -> str | None:
    if isinstance(value, bool) or not isinstance(value, (int, str)):
        return None
    digits = str(value).strip()
    if not digits.isdigit():
        return None
    return digits.zfill(10)
