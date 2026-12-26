import json
from http.server import ThreadingHTTPServer
from io import BytesIO
from threading import Thread
from urllib.request import urlopen

from pypdf import PdfWriter

from ingest.closed_sets import FactKind, Form
from ingest.fetch_filings import archive_url, cik_for_names, download_and_parse, latest_filing
from ingest.health import HealthHandler
from ingest.sec_client import SecClient

TICKERS = {
    "0": {"cik_str": 320193, "ticker": "AAPL", "title": "Apple Inc."},
    "1": {"cik_str": 789019, "ticker": "MSFT", "title": "Microsoft Corporation"},
}


def test_when_the_legal_name_matches_then_the_cik_is_ten_digits() -> None:
    assert cik_for_names(TICKERS, "Apple Inc.", "Apple") == "0000320193"


def test_when_only_the_common_name_is_a_prefix_then_the_cik_matches() -> None:
    assert cik_for_names(TICKERS, "Apple", "") == "0000320193"


def test_when_the_sec_title_uses_an_abbreviation_then_the_legal_name_still_matches() -> None:
    tickers = {"0": {"cik_str": 789019, "ticker": "MSFT", "title": "MICROSOFT CORP"}}

    assert cik_for_names(tickers, "Microsoft Corporation", "Microsoft") == "0000789019"


def test_when_two_companies_share_a_first_word_then_the_full_name_selects_one() -> None:
    tickers = {
        "0": {"cik_str": 21344, "ticker": "KO", "title": "COCA COLA CO"},
        "1": {"cik_str": 317540, "ticker": "COKE", "title": "Coca-Cola Consolidated, Inc."},
    }

    assert cik_for_names(tickers, "The Coca-Cola Company", "Coca-Cola") == "0000021344"


def test_when_the_name_is_unknown_then_there_is_no_cik() -> None:
    assert cik_for_names(TICKERS, "Stripe", "Stripe") is None


def test_when_the_payload_has_a_cik_then_the_ticker_list_is_not_read() -> None:
    seen: list[str] = []

    def transport(url: str) -> str | bytes:
        seen.append(url)
        if url.endswith("CIK0000034088.json"):
            recent = {
                "form": ["10-K", "10-Q", "ARS"],
                "accessionNumber": ["0001-26-000001", "0001-26-000002", "0001-26-000003"],
                "primaryDocument": ["k.htm", "q.htm", "ars.pdf"],
                "filingDate": ["2026-02-18", "2026-08-03", "2026-04-08"],
            }
            return json.dumps({"filings": {"recent": recent}})
        if "companyfacts" in url:
            return json.dumps({"facts": {}})
        if url.endswith("ars.pdf"):
            return pdf_bytes()
        if url.endswith(".htm"):
            return "<p>Item 1A. Risk Factors</p><p>Supply risk.</p>"
        raise AssertionError(url)

    client = SecClient("ada@example.com", transport, sleep=lambda _seconds: None, now=lambda: 1.0)
    request_payload = {
        "companyId": "exxon-mobil",
        "legalName": "ExxonMobil Holdings Corp",
        "commonName": "Exxon Mobil",
        "cik": "0000034088",
    }
    body = download_and_parse(request_payload, "ada@example.com", client)

    assert "company_tickers.json" not in "".join(seen)
    assert body["ok"] is True
    assert body["cik"] == "0000034088"


def test_when_filings_exist_then_the_newest_form_is_chosen() -> None:
    recent = {
        "form": ["10-K", "10-Q", "10-K"],
        "accessionNumber": ["0001-24-000001", "0001-24-000002", "0001-25-000003"],
        "primaryDocument": ["old.htm", "q.htm", "new.htm"],
        "filingDate": ["2024-11-01", "2025-02-01", "2025-11-01"],
    }

    chosen = latest_filing(recent, Form.ten_k)

    assert chosen is not None
    assert chosen["document"] == "new.htm"
    assert chosen["filingDate"] == "2025-11-01"


def test_when_an_archive_url_is_built_then_the_cik_and_accession_have_no_padding() -> None:
    url = archive_url("0000320193", "0000320193-24-000123", "aapl-20240928.htm")

    assert (
        url == "https://www.sec.gov/Archives/edgar/data/320193/000032019324000123/aapl-20240928.htm"
    )


def test_when_the_email_is_blank_then_the_download_fails_before_the_network() -> None:
    request_payload: dict[str, object] = {"companyId": "apple", "legalName": "Apple Inc."}
    body = download_and_parse(request_payload, "  ")

    assert body["ok"] is False
    assert body["failureReason"] == "SEC_CONTACT_EMAIL is required."


def test_when_the_sec_files_are_present_then_the_parse_body_is_ready() -> None:
    submissions = {
        "filings": {
            "recent": {
                "form": ["10-K", "10-Q", "ARS"],
                "accessionNumber": ["0001-25-000001", "0001-25-000002", "0001-25-000003"],
                "primaryDocument": ["k.htm", "q.htm", "ars.pdf"],
                "filingDate": ["2025-11-01", "2025-08-01", "2025-11-01"],
            }
        }
    }
    company_facts = {
        "facts": {
            "us-gaap": {
                "Revenues": {
                    "units": {
                        "USD": [
                            {
                                "end": "2025-09-27",
                                "val": 100,
                                "form": "10-K",
                                "filed": "2025-11-01",
                                "fp": "FY",
                            }
                        ]
                    }
                }
            }
        }
    }
    pages: dict[str, str | bytes] = {
        "https://www.sec.gov/files/company_tickers.json": json.dumps(TICKERS),
        "https://data.sec.gov/submissions/CIK0000320193.json": json.dumps(submissions),
        "https://data.sec.gov/api/xbrl/companyfacts/CIK0000320193.json": json.dumps(company_facts),
        "https://www.sec.gov/Archives/edgar/data/320193/000125000001/k.htm": (
            "<p>Item 1. Business</p><p>Devices.</p>"
            "<p>Item 1A. Risk Factors</p><p>Supply risk.</p>"
            "<p>Item 7. Management Discussion</p><p>Grew.</p>"
        ),
        "https://www.sec.gov/Archives/edgar/data/320193/000125000002/q.htm": (
            "<p>Item 2. Management Discussion</p><p>The quarter grew.</p>"
        ),
        "https://www.sec.gov/Archives/edgar/data/320193/000125000003/ars.pdf": pdf_bytes(),
    }

    def transport(url: str) -> str | bytes:
        if url.endswith("ars.pdf"):
            return pdf_bytes()
        return pages[url]

    client = SecClient("ada@example.com", transport, sleep=lambda _seconds: None, now=lambda: 1.0)
    request_payload: dict[str, object] = {
        "companyId": "apple",
        "legalName": "Apple Inc.",
        "commonName": "Apple",
    }
    body = download_and_parse(request_payload, "ada@example.com", client)

    assert body["ok"] is True
    assert body["cik"] == "0000320193"
    facts = body["facts"]
    assert isinstance(facts, list)
    assert facts[0]["tag"] == "us-gaap:Revenues"
    assert facts[0]["kind"] == FactKind.annual
    assert facts[0]["archiveUrl"].endswith("/k.htm")
    chunks = body["chunks"]
    assert isinstance(chunks, list)
    locations = [chunk["location"] for chunk in chunks]
    assert "Item 1A" in locations


def test_when_the_ars_is_missing_then_the_parse_body_is_ready() -> None:
    submissions = {
        "filings": {
            "recent": {
                "form": ["10-K", "10-Q"],
                "accessionNumber": ["0001-25-000001", "0001-25-000002"],
                "primaryDocument": ["k.htm", "q.htm"],
                "filingDate": ["2025-11-01", "2025-08-01"],
            }
        }
    }
    company_facts = {
        "facts": {
            "us-gaap": {
                "Revenues": {
                    "units": {
                        "USD": [
                            {
                                "end": "2025-09-27",
                                "val": 100,
                                "form": "10-K",
                                "filed": "2025-11-01",
                                "fp": "FY",
                            }
                        ]
                    }
                }
            }
        }
    }
    pages: dict[str, str] = {
        "https://www.sec.gov/files/company_tickers.json": json.dumps(TICKERS),
        "https://data.sec.gov/submissions/CIK0000320193.json": json.dumps(submissions),
        "https://data.sec.gov/api/xbrl/companyfacts/CIK0000320193.json": json.dumps(company_facts),
        "https://www.sec.gov/Archives/edgar/data/320193/000125000001/k.htm": (
            "<p>Item 1. Business</p><p>Devices.</p>"
            "<p>Item 1A. Risk Factors</p><p>Supply risk.</p>"
            "<p>Item 7. Management Discussion</p><p>Grew.</p>"
        ),
        "https://www.sec.gov/Archives/edgar/data/320193/000125000002/q.htm": (
            "<p>Item 2. Management Discussion</p><p>The quarter grew.</p>"
        ),
    }

    def transport(url: str) -> str:
        return pages[url]

    client = SecClient("ada@example.com", transport, sleep=lambda _seconds: None, now=lambda: 1.0)
    request_payload: dict[str, object] = {
        "companyId": "apple",
        "legalName": "Apple Inc.",
        "commonName": "Apple",
    }
    body = download_and_parse(request_payload, "ada@example.com", client)

    assert body["ok"] is True
    chunks = body["chunks"]
    assert isinstance(chunks, list)
    assert all(chunk["form"] != Form.ars for chunk in chunks)


def test_when_the_ars_document_is_html_then_the_parse_body_is_ready() -> None:
    submissions = {
        "filings": {
            "recent": {
                "form": ["10-K", "10-Q", "ARS"],
                "accessionNumber": ["0001-25-000001", "0001-25-000002", "0001-25-000003"],
                "primaryDocument": ["k.htm", "q.htm", "ars.htm"],
                "filingDate": ["2025-11-01", "2025-08-01", "2025-11-01"],
            }
        }
    }
    company_facts = {
        "facts": {
            "us-gaap": {
                "Revenues": {
                    "units": {
                        "USD": [
                            {
                                "end": "2025-09-27",
                                "val": 100,
                                "form": "10-K",
                                "filed": "2025-11-01",
                                "fp": "FY",
                            }
                        ]
                    }
                }
            }
        }
    }
    pages: dict[str, str | bytes] = {
        "https://www.sec.gov/files/company_tickers.json": json.dumps(TICKERS),
        "https://data.sec.gov/submissions/CIK0000320193.json": json.dumps(submissions),
        "https://data.sec.gov/api/xbrl/companyfacts/CIK0000320193.json": json.dumps(company_facts),
        "https://www.sec.gov/Archives/edgar/data/320193/000125000001/k.htm": (
            "<p>Item 1. Business</p><p>Devices.</p>"
            "<p>Item 1A. Risk Factors</p><p>Supply risk.</p>"
            "<p>Item 7. Management Discussion</p><p>Grew.</p>"
        ),
        "https://www.sec.gov/Archives/edgar/data/320193/000125000002/q.htm": (
            "<p>Item 2. Management Discussion</p><p>The quarter grew.</p>"
        ),
        "https://www.sec.gov/Archives/edgar/data/320193/000125000003/ars.htm": (
            "<html><body><p>The annual report describes the year.</p></body></html>"
        ),
    }

    def transport(url: str) -> str | bytes:
        value = pages[url]
        if url.endswith("ars.htm"):
            return str(value).encode("utf-8")
        return value

    client = SecClient("ada@example.com", transport, sleep=lambda _seconds: None, now=lambda: 1.0)
    request_payload: dict[str, object] = {
        "companyId": "apple",
        "legalName": "Apple Inc.",
        "commonName": "Apple",
    }
    body = download_and_parse(request_payload, "ada@example.com", client)
    chunks = body["chunks"]

    assert body["ok"] is True
    assert isinstance(chunks, list)
    assert any(chunk["form"] == Form.ars for chunk in chunks)


def test_when_parse_is_posted_then_the_handler_returns_the_parser_body() -> None:
    original = HealthHandler.parser
    HealthHandler.parser = static_ready
    server = ThreadingHTTPServer(("127.0.0.1", 0), HealthHandler)
    thread = Thread(target=server.serve_forever)
    thread.start()
    port = server.server_address[1]
    try:
        request_payload = {"companyId": "apple", "legalName": "Apple Inc."}
        request_body = json.dumps(request_payload).encode("utf-8")
        with urlopen(f"http://127.0.0.1:{port}/parse", data=request_body) as response:
            body = json.loads(response.read().decode("utf-8"))
            status = response.status
    finally:
        HealthHandler.parser = original
        server.shutdown()
        thread.join()

    assert status == 200
    assert body["ok"] is True
    assert body["cik"] == "0000320193"


def static_ready(_payload: dict[str, object]) -> dict[str, object]:
    return {"ok": True, "failureReason": "", "cik": "0000320193", "facts": [], "chunks": []}


def pdf_bytes() -> bytes:
    writer = PdfWriter()
    writer.add_blank_page(width=72, height=72)
    buffer = BytesIO()
    writer.write(buffer)
    return buffer.getvalue()
