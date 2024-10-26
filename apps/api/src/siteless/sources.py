"""Where places come from: one interface over Serper (Google Maps) and OpenStreetMap (D24)."""

from typing import Protocol

from pydantic import Field

from siteless.categories import OTHER
from siteless.models import Area, Frozen, Place, SearchQuery, SourceName
from siteless.planner import SearchPlan


class SourceError(Exception):
    """One search failed; the run reports it and goes on with the next."""


class SourceRejectedError(SourceError):
    """The source refuses this configuration: every further search would fail the same way."""


class PlaceSearch(Frozen):
    """One term searched in one area: what every place source is asked."""

    query: SearchQuery
    area: Area | None = Field(
        default=None,
        description="The circle to search: the query's own area, else its city's centre and "
        "radius; None for cities stored without them",
    )
    niche_category: str = Field(
        default=OTHER, description="The plan's category, for sources that search by tags"
    )


class SourceResult(Frozen):
    places: tuple[Place, ...]
    credits: int = Field(ge=0, description="Serper credits spent; 0 when cached or free")
    cached: bool
    truncated: bool = Field(
        default=False, description="The source's result cap was reached: more places exist"
    )


class PlaceSource(Protocol):
    @property
    def name(self) -> SourceName: ...

    async def search(self, search: PlaceSearch) -> SourceResult: ...


def place_searches(plan: SearchPlan, niche_category: str) -> list[PlaceSearch]:
    """The plan's queries, each with its area (D22) or its city's circle (D18)."""
    circles = {
        (city.name, city.region): Area(lat=city.lat, lng=city.lng, radius_km=city.radius_km)
        for city in plan.cities
        if city.lat is not None and city.lng is not None and city.radius_km is not None
    }
    return [
        PlaceSearch(
            query=query,
            area=query.area or circles.get((query.city, query.region)),
            niche_category=niche_category,
        )
        for query in plan.queries()
    ]
