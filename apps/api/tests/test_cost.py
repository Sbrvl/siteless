import pytest

from siteless.cost import estimate_cost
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
