from dataclasses import dataclass

from ingest.closed_sets import FactKind, Form

REVENUE_TAGS = (
    "Revenues",
    "RevenueFromContractWithCustomerExcludingAssessedTax",
    "SalesRevenueNet",
)
CASH_TAGS = ("CashAndCashEquivalentsAtCarryingValue",)
CASH_FLOW_TAGS = ("NetCashProvidedByUsedInOperatingActivities",)
COMPENSATION_TAGS = ("ShareBasedCompensation",)
COGS_TAGS = ("CostOfRevenue", "CostOfGoodsAndServicesSold", "CostOfGoodsSold")
INVENTORY_TAGS = ("InventoryNet",)
PAYABLE_TAGS = ("AccountsPayableCurrent", "AccountsPayable")
INCOME_TAGS = ("NetIncomeLoss", "NetIncomeLossAvailableToCommonStockholdersBasic")
ASSET_TAGS = ("Assets",)
CAPEX_TAGS = ("PaymentsToAcquirePropertyPlantAndEquipment", "PaymentsToAcquireProductiveAssets")
DEPRECIATION_TAGS = (
    "DepreciationDepletionAndAmortization",
    "DepreciationAndAmortization",
    "Depreciation",
)
OPERATING_INCOME_TAGS = ("OperatingIncomeLoss",)
DEBT_TAGS = ("LongTermDebt", "LongTermDebtNoncurrent", "DebtCurrent")
DIVIDEND_TAGS = ("PaymentsOfDividends", "PaymentsOfDividendsCommonStock")

FIGURE_TAGS = {
    "revenue": REVENUE_TAGS,
    "cash": CASH_TAGS,
    "operatingCashFlow": CASH_FLOW_TAGS,
    "stockBasedCompensation": COMPENSATION_TAGS,
    "cogs": COGS_TAGS,
    "inventory": INVENTORY_TAGS,
    "payables": PAYABLE_TAGS,
    "netIncome": INCOME_TAGS,
    "assets": ASSET_TAGS,
    "capex": CAPEX_TAGS,
    "depreciation": DEPRECIATION_TAGS,
    "operatingIncome": OPERATING_INCOME_TAGS,
    "debt": DEBT_TAGS,
    "dividends": DIVIDEND_TAGS,
}


@dataclass(frozen=True)
class FactDraft:
    tag: str
    period: str
    kind: str
    unit: str
    value: str
    form: str
    filing_date: str


def parse_companyfacts(payload: dict[str, object]) -> list[FactDraft]:
    facts = payload.get("facts")
    if not isinstance(facts, dict):
        return []
    gaap = facts.get("us-gaap")
    if not isinstance(gaap, dict):
        return []
    drafts: list[FactDraft] = []
    for names in FIGURE_TAGS.values():
        for name in names:
            concept = gaap.get(name)
            if not isinstance(concept, dict):
                continue
            drafts.extend(drafts_for_concept(f"us-gaap:{name}", concept))
    return drafts


def drafts_for_concept(tag: str, concept: dict[str, object]) -> list[FactDraft]:
    units = concept.get("units")
    if not isinstance(units, dict):
        return []
    drafts: list[FactDraft] = []
    for unit, entries in units.items():
        if not isinstance(unit, str) or not isinstance(entries, list):
            continue
        for entry in entries:
            draft = draft_from_entry(tag, unit, entry)
            if draft is not None:
                drafts.append(draft)
    return drafts


def draft_from_entry(tag: str, unit: str, entry: object) -> FactDraft | None:
    if not isinstance(entry, dict):
        return None
    end = entry.get("end")
    form = entry.get("form")
    filed = entry.get("filed")
    fp = entry.get("fp")
    if not isinstance(end, str) or not isinstance(form, str) or not isinstance(filed, str):
        return None
    if form not in {Form.ten_k, Form.ten_q}:
        return None
    kind = FactKind.annual if fp == "FY" else FactKind.quarterly
    return FactDraft(
        tag=tag,
        period=end,
        kind=kind,
        unit=unit,
        value=value_text(entry.get("val")),
        form=form,
        filing_date=filed,
    )


def value_text(value: object) -> str:
    if isinstance(value, bool) or value is None:
        return ""
    if isinstance(value, int):
        return str(value)
    if isinstance(value, float) and value.is_integer():
        return str(int(value))
    return str(value)
