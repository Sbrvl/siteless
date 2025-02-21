import pytest

from siteless.cost import cost_label, estimate_cost
from siteless.models import SourceName
from siteless.planner import City, SearchPlan, Term


def test_estimate_counts_every_query_and_prices_its_credits() -> None:
    plan = SearchPlan(
        niche="plumber",
        region="Montreal",
        country="CA",
        sub_niches=[Term(text="plumber", language="en"), Term(text="plombier", language="fr")],
        cities=[City(name="Montréal", region="QC"), City(name="Laval", region="QC")],
        dropped=[],
    )

    estimate = estimate_cost(plan, credits_per_query=3, usd_per_credit=0.001)

    assert estimate.queries == 4
    assert estimate.credits == 12
    assert estimate.usd == pytest.approx(0.012)


def test_an_openstreetmap_plan_is_free_and_says_so() -> None:
    plan = SearchPlan(
        niche="plumber",
        region="Laval",
        country="CA",
        sub_niches=[Term(text="plumber", language="en")],
        cities=[City(name="Laval", region="QC")],
        dropped=[],
    )

    estimate = estimate_cost(plan, credits_per_query=3, usd_per_credit=0.001, source="osm")

    assert (estimate.queries, estimate.credits, estimate.usd) == (1, 0, 0.0)
    assert estimate.label == "free (OpenStreetMap)"


@pytest.mark.parametrize(
    ("source", "credits", "usd", "label"),
    [
        ("osm", 0, 0.0, "free (OpenStreetMap)"),
        ("serper", 0, 0.0, "free"),
        ("serper", 150, 0.15, "150 credits · $0.15"),
    ],
)
def test_cost_labels(source: SourceName, credits: int, usd: float, label: str) -> None:
    assert cost_label(source, credits, usd) == label
