"""Where places come from: one interface over Serper (Google Maps) and OpenStreetMap (D24)."""

from typing import Protocol

from pydantic import Field

from siteless.categories import OTHER
from siteless.models import Frozen, Place, SearchQuery, SourceName
from siteless.planner import SearchPlan


class SourceError(Exception):
    """One search failed; the run reports it and goes on with the next."""


class SourceRejectedError(SourceError):
    """The source refuses this configuration: every further search would fail the same way."""


class Circle(Frozen):
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    radius_km: float = Field(gt=0)


class PlaceSearch(Frozen):
    """One term searched in one area: what every place source is asked."""

    query: SearchQuery
    circle: Circle | None = Field(
        default=None, description="The city's centre and radius; None for plans stored before them"
    )
    niche_category: str = Field(
        default=OTHER, description="The plan's category, for sources that search by tags"
    )


class SourceResult(Frozen):
    places: tuple[Place, ...]
    credits: int = Field(ge=0, description="Serper credits spent; 0 when cached or free")
    cached: bool


class PlaceSource(Protocol):
    @property
    def name(self) -> SourceName: ...

    async def search(self, search: PlaceSearch) -> SourceResult: ...


def place_searches(plan: SearchPlan, niche_category: str) -> list[PlaceSearch]:
    """The plan's queries, each with the circle of its city (decision D18)."""
    circles = {
        (city.name, city.region): Circle(lat=city.lat, lng=city.lng, radius_km=city.radius_km)
        for city in plan.cities
        if city.lat is not None and city.lng is not None and city.radius_km is not None
    }
    return [
        PlaceSearch(
            query=query,
            circle=circles.get((query.city, query.region)),
            niche_category=niche_category,
        )
        for query in plan.queries()
    ]
