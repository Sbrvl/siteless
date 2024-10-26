from siteless.planner import City, SearchPlan, Term
from siteless.sources import Circle, place_searches


def test_each_query_carries_its_city_circle_and_the_niche_category() -> None:
    plan = SearchPlan(
        niche="plombier",
        region="Laval",
        country="CA",
        sub_niches=[Term(text="plombier", language="fr"), Term(text="plumber", language="en")],
        cities=[
            City(name="Laval", region="QC", lat=45.57, lng=-73.69, radius_km=12),
            City(name="Terrebonne", region="QC"),
        ],
        dropped=[],
    )

    searches = place_searches(plan, "plumber")

    assert [(s.query.term, s.query.city, s.circle) for s in searches] == [
        ("plombier", "Laval", Circle(lat=45.57, lng=-73.69, radius_km=12)),
        ("plombier", "Terrebonne", None),
        ("plumber", "Laval", Circle(lat=45.57, lng=-73.69, radius_km=12)),
        ("plumber", "Terrebonne", None),
    ]
    assert {s.niche_category for s in searches} == {"plumber"}
