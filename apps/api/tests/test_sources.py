from siteless.models import Area
from siteless.planner import City, SearchPlan, Term
from siteless.sources import place_searches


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

    assert [(s.query.term, s.query.city, s.area) for s in searches] == [
        ("plombier", "Laval", Area(lat=45.57, lng=-73.69, radius_km=12)),
        ("plombier", "Terrebonne", None),
        ("plumber", "Laval", Area(lat=45.57, lng=-73.69, radius_km=12)),
        ("plumber", "Terrebonne", None),
    ]
    assert {s.niche_category for s in searches} == {"plumber"}


def test_an_area_plan_searches_its_drawn_circle() -> None:
    area = Area(lat=52.4986, lng=13.403, radius_km=2)
    plan = SearchPlan(
        niche="Klempner",
        region="Kreuzberg",
        country="DE",
        sub_niches=[Term(text="Klempner", language="de")],
        cities=[City(name="Kreuzberg", region="", lat=52.5, lng=13.4, radius_km=3)],
        dropped=[],
        area=area,
    )
    assert [s.area for s in place_searches(plan, "plumber")] == [area]
