from ingest import PACKAGE_NAME


def test_when_the_ingest_package_loads_then_its_name_is_ingest() -> None:
    assert PACKAGE_NAME == "ingest"
