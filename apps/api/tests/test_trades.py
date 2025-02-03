import pytest

from siteless.categories import _CATEGORY_KEYWORDS, OTHER, normalise_category
from siteless.trades import LANGUAGES, dictionary_language, find_trade, trades


def test_the_dictionary_loads_with_every_language_for_every_trade() -> None:
    loaded = trades()

    assert len(loaded) >= 80
    for trade in loaded:
        assert set(trade.terms) == set(LANGUAGES), trade.name
        assert all(1 <= len(terms) <= 3 for terms in trade.terms.values()), trade.name


def test_each_trade_name_maps_to_its_category() -> None:
    for trade in trades():
        assert normalise_category([trade.name]) == trade.category, trade.name


def test_every_category_has_a_trade() -> None:
    covered = {trade.category for trade in trades()}

    assert {category for category, _ in _CATEGORY_KEYWORDS} | {OTHER} == covered


@pytest.mark.parametrize(
    ("niche", "trade"),
    [
        ("plumber", "plumber"),
        ("Plumbers", "plumber"),
        ("Klempner", "plumber"),
        ("électricien", "electrician"),
        ("Electricien", "electrician"),
        ("panadería", "bakery"),
        ("déneigement", "snow removal"),
        ("mechanic", "auto repair"),
        ("水道修理", "plumber"),
        ("kitchen remodeler", "kitchen remodeler"),
        ("hair salon", "hair salon"),
        # A "salón de belleza" is a beauty salon in general, not a hairdresser.
        ("salón de belleza", "beauty salon"),
        ("salão de beleza", "beauty salon"),
        ("copritetto", "roofer"),
        ("impresa di coperture", "roofer"),
    ],
)
def test_find_trade_reads_a_niche_in_any_language(niche: str, trade: str) -> None:
    match = find_trade(niche)

    assert match is not None
    assert (match.trade.name, match.exact) == (trade, True)


def test_a_niche_containing_a_trade_term_is_a_narrower_form_of_it() -> None:
    match = find_trade("24h emergency plumber")

    assert match is not None
    assert (match.trade.name, match.exact) == ("plumber", False)


@pytest.mark.parametrize("niche", ["quantum consultant", "bar mitzvah planner", ""])
def test_an_unknown_niche_has_no_trade(niche: str) -> None:
    assert find_trade(niche) is None


def test_norwegian_variants_read_as_the_dictionary_language() -> None:
    assert [dictionary_language(code) for code in ("nb", "nn", "no", "fr")] == [
        "no",
        "no",
        "no",
        "fr",
    ]
