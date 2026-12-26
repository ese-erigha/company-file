import json
from http.server import ThreadingHTTPServer
from io import BytesIO
from threading import Thread
from urllib.request import urlopen

from pypdf import PdfWriter

from ingest.apply_filing import RowStore, apply_filing, chunks_from_html
from ingest.closed_sets import CompanyStatus, FactKind, Form
from ingest.company_loop import CompanyFiles, ingest_companies
from ingest.companyfacts import FactDraft, parse_companyfacts
from ingest.health import HealthHandler
from ingest.html_items import parse_html_items
from ingest.pdf_pages import parse_pdf_bytes, parse_pdf_pages
from ingest.sec_client import SEC_MAX_REQUESTS_PER_SECOND, SecClient

TEN_K = """
<html><body>
<p>Item 1. Business</p>
<p>The company sells devices.</p>
<table><tr><td>Revenue</td><td>100</td></tr></table>
<p>Item 1A. Risk Factors</p>
<p>Supply risk.</p>
<p>Item 1B. Unresolved Staff Comments</p>
<p>None.</p>
<p>Item 7. Management Discussion</p>
<p>Results grew.</p>
<p>Item 8. Financial Statements</p>
<p>Skip me.</p>
</body></html>
"""

TEN_Q = """
<html><body>
<p>Item 1. Financial Statements</p>
<p>The statements follow.</p>
<p>Item 1A. Risk Factors</p>
<p>A new risk.</p>
<p>Item 2. Management Discussion</p>
<p>The quarter grew.</p>
<p>Item 3. Quantitative Disclosures</p>
<p>Skip me.</p>
</body></html>
"""


def test_when_a_10k_is_parsed_then_it_keeps_item_1_item_1a_item_7_and_the_whole_table() -> None:
    chunks = parse_html_items(TEN_K, Form.ten_k)
    by_location = {chunk.location: chunk.text for chunk in chunks}

    assert set(by_location) == {"Item 1", "Item 1A", "Item 7"}
    assert "sells devices" in by_location["Item 1"]
    assert "Revenue" in by_location["Item 1"]
    assert "100" in by_location["Item 1"]
    assert "100" not in by_location["Item 7"]
    assert "Results grew" not in by_location["Item 1"]


def test_when_item_1a_appears_twice_then_the_longer_section_is_kept() -> None:
    html = "Item 1A. Short. Item 7. Other. Item 1A. Supply risk is the longer section."

    chunks = parse_html_items(html, Form.ten_k)
    by_location = {chunk.location: chunk.text for chunk in chunks}

    assert "longer section" in by_location["Item 1A"]
    assert "Short" not in by_location["Item 1A"]


def test_when_the_item_label_uses_a_nbsp_entity_then_item_1a_is_kept() -> None:
    chunks = parse_html_items("<p>Item&nbsp;1A. Supply risk.</p>", Form.ten_k)

    assert chunks[0].location == "Item 1A"
    assert "Supply risk" in chunks[0].text


def test_when_a_10q_is_parsed_then_it_skips_item_1_and_keeps_item_2_and_item_1a() -> None:
    chunks = parse_html_items(TEN_Q, Form.ten_q)
    locations = [chunk.location for chunk in chunks]

    assert "Item 1" not in locations
    assert "Item 1A" in locations
    assert "Item 2" in locations
    assert "The statements follow" not in " ".join(chunk.text for chunk in chunks)


def test_when_a_pdf_page_has_no_text_layer_then_that_page_is_skipped() -> None:
    pages = parse_pdf_pages(["Revenue grew.", " "])

    assert [page.location for page in pages] == ["1"]
    assert pages[0].text == "Revenue grew."
    assert parse_pdf_bytes(blank_pdf()) == []


def test_when_the_annual_report_is_html_then_the_company_is_ready() -> None:
    html = b"<html><body><p>The annual report describes the business.</p></body></html>"
    company = CompanyFiles("meta", TEN_K, TEN_Q, html, {}, "2024-11-01")

    result = ingest_companies([company])[0]
    locations = [chunk.location for chunk in result.chunks if chunk.form == Form.ars]

    assert result.status == CompanyStatus.ready
    assert locations == ["1"]


def test_when_the_ars_is_missing_then_that_company_fails_and_the_next_company_still_runs() -> None:
    missing_facts: dict[str, object] = {}
    present_facts: dict[str, object] = {}
    missing = CompanyFiles("missing", TEN_K, TEN_Q, None, missing_facts, "2024-11-01")
    present = CompanyFiles("present", TEN_K, TEN_Q, blank_pdf(), present_facts, "2024-11-01")

    results = ingest_companies([missing, present])

    assert results[0].status == CompanyStatus.failed
    assert results[0].failure_reason != ""
    assert results[1].status == CompanyStatus.ready
    assert results[1].company_id == "present"


def test_when_the_same_filing_is_applied_twice_then_the_row_count_stays_the_same() -> None:
    store = RowStore()
    facts = [
        FactDraft(
            "us-gaap:Revenues", "2024-09-28", FactKind.annual, "USD", "10", Form.ten_k, "2024-11-01"
        )
    ]
    chunks = chunks_from_html(
        "apple", Form.ten_k, "2024-11-01", parse_html_items(TEN_K, Form.ten_k)
    )

    apply_filing(store, "apple", facts, chunks)
    apply_filing(store, "apple", facts, chunks)

    assert len(store.facts) == 1
    assert len(store.chunks) == len(chunks)


def test_when_companyfacts_has_annual_revenue_then_the_fact_kind_is_annual() -> None:
    payload: dict[str, object] = {
        "facts": {
            "us-gaap": {
                "Revenues": {
                    "units": {
                        "USD": [
                            {
                                "end": "2024-09-28",
                                "val": 10,
                                "form": Form.ten_k,
                                "filed": "2024-11-01",
                                "fp": "FY",
                            }
                        ]
                    }
                }
            }
        }
    }

    drafts = parse_companyfacts(payload)

    assert drafts[0].kind == FactKind.annual
    assert drafts[0].form == Form.ten_k
    assert drafts[0].filing_date == "2024-11-01"
    assert drafts[0].value == "10"


def test_when_the_sec_client_is_configured_then_the_rate_limit_is_10() -> None:
    assert SEC_MAX_REQUESTS_PER_SECOND == 10


def test_when_the_sec_client_reads_a_url_then_it_uses_the_transport() -> None:
    seen: list[str] = []

    def transport(url: str) -> str:
        seen.append(url)
        return "ok"

    client = SecClient("ada@example.com", transport, sleep=lambda _seconds: None, now=lambda: 1.0)

    assert client.get("https://example.test/filing") == "ok"
    assert seen == ["https://example.test/filing"]
    assert client.user_agent == "Company File ada@example.com"


def test_when_health_is_requested_then_the_body_is_ok() -> None:
    server = ThreadingHTTPServer(("127.0.0.1", 0), HealthHandler)
    thread = Thread(target=server.serve_forever)
    thread.start()
    port = server.server_address[1]
    try:
        with urlopen(f"http://127.0.0.1:{port}/health") as response:
            body = json.loads(response.read().decode("utf-8"))
            status = response.status
    finally:
        server.shutdown()
        thread.join()

    assert status == 200
    assert body == {"ok": True}


def blank_pdf() -> bytes:
    writer = PdfWriter()
    writer.add_blank_page(width=72, height=72)
    buffer = BytesIO()
    writer.write(buffer)
    return buffer.getvalue()
