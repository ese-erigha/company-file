"""The same closed sets as company-file-domain. Python cannot import that package."""


class CompanyStatus:
    pending = "pending"
    processing = "processing"
    ready = "ready"
    failed = "failed"


class FileType:
    json = "json"
    html = "html"
    pdf = "pdf"


class Form:
    ten_k = "10-K"
    ten_q = "10-Q"
    ars = "ARS"


class EntityType:
    product = "product"
    segment = "segment"
    subsidiary = "subsidiary"
    officer = "officer"


class FactKind:
    annual = "annual"
    quarterly = "quarterly"
