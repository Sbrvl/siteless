import pytest

from siteless.countries import ISO_COUNTRIES, country_code, country_name


@pytest.mark.parametrize(
    ("answer", "code"),
    [("de", "DE"), (" CA ", "CA"), ("UK", "GB"), ("uk", "GB"), ("GB", "GB")],
)
def test_country_code_reads_iso_codes_and_uk(answer: str, code: str) -> None:
    assert country_code(answer) == code


@pytest.mark.parametrize("answer", ["", "XX", "Germany", "DEU", "AC", "TA", "XK", "EU"])
def test_country_code_refuses_anything_outside_iso_3166_1(answer: str) -> None:
    assert country_code(answer) is None


def test_the_iso_set_has_every_inhabited_country_and_nothing_else() -> None:
    assert {"CA", "US", "GB", "DE", "JP", "BR", "NG", "MX", "PS", "TW"} <= ISO_COUNTRIES
    assert not {"AC", "TA", "XK", "UK", "EU"} & ISO_COUNTRIES
    assert all(len(code) == 2 and code.isupper() for code in ISO_COUNTRIES)


@pytest.mark.parametrize(
    ("code", "name"),
    [
        ("CA", "Canada"),
        ("US", "United States"),
        ("GB", "United Kingdom"),
        ("DE", "Germany"),
        ("JP", "Japan"),
        ("MF", "Saint Martin"),
        ("EH", "Western Sahara"),
    ],
)
def test_country_name_is_the_english_name(code: str, name: str) -> None:
    assert country_name(code) == name


def test_every_iso_country_has_a_name() -> None:
    assert all(country_name(code) != code for code in ISO_COUNTRIES)
