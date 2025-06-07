"""The domain vocabulary shared by the search, enrichment, storage and API layers."""

from enum import StrEnum
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

# ISO 3166-1 alpha-2, upper case, e.g. CA, DE, JP.
Country = Annotated[str, StringConstraints(pattern=r"^[A-Z]{2}$")]
# BCP-47 primary language subtag, lower case, e.g. en, fr, pt, ja.
Language = Annotated[str, StringConstraints(pattern=r"^[a-z]{2,3}$")]
# Where a place was found: Google Maps through Serper, or OpenStreetMap (decision D24).
SourceName = Literal["serper", "osm"]


class Frozen(BaseModel):
    model_config = ConfigDict(frozen=True)


class Area(Frozen):
    """A circle on the map, as "search this area" and a drawn circle send it (decision D22)."""

    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    radius_km: float = Field(ge=0.5, le=50, description="0.5 to 50 km")


class SearchQuery(Frozen):
    """One Google Maps search: a term in one city of one country, one result page."""

    term: str = Field(min_length=1)
    city: str = Field(min_length=1)
    region: str = Field(
        default="", description="State, province or prefecture, e.g. QC or NSW; may be empty"
    )
    country: Country
    language: Language = Field(default="en", description="Language the term is written in")
    page: int = Field(default=1, ge=1)
    area: Area | None = Field(
        default=None,
        description="Searched around this circle instead of by city name (decision D22); "
        "`city` then only names the area",
    )

    @property
    def q(self) -> str:
        if self.area is not None:
            return self.term
        # A city-state ("Berlin, Berlin") or a region-less city reads better without the repeat.
        if not self.region or self.region.casefold() == self.city.casefold():
            return f"{self.term} {self.city}"
        return f"{self.term} {self.city}, {self.region}"


class Place(Frozen):
    """A business as returned by a maps search, before any judgement about it."""

    place_id: str | None
    cid: str | None = None
    osm_id: str | None = Field(
        default=None,
        description="OpenStreetMap element, e.g. node/123; Google ids stay in place_id",
    )
    name: str
    address: str
    latitude: float | None = None
    longitude: float | None = None
    phone: str | None = None
    website: str | None = None
    types: tuple[str, ...] = ()
    rating: float | None = None
    review_count: int = 0
    thumbnail_url: str | None = None
    opening_hours: dict[str, str] | None = Field(
        default=None, description="Opening hours as Google lists them: day name to text"
    )
    price_level: str | None = Field(default=None, description="Google's price band, e.g. $$")
    description: str | None = None
    source: SourceName = "serper"
    source_query: SearchQuery


class Presence(StrEnum):
    NONE = "none"
    SOCIAL_ONLY = "social_only"
    HAS_SITE = "has_site"


class PlaceStatus(StrEnum):
    """Where a place is in the user's pipeline (decision D20)."""

    NEW = "new"
    CONTACTED = "contacted"
    MEETING = "meeting"
    WON = "won"
    LOST = "lost"


class PresenceVerdict(Frozen):
    label: Presence
    signals: tuple[str, ...] = Field(description="Plain-language reasons for the label")


class PhoneInfo(Frozen):
    e164: str | None
    valid: bool
    kind: Literal["mobile", "fixed", "unknown"] = "unknown"


class LeadScore(Frozen):
    score: int = Field(ge=0, le=100)
    reasons: tuple[str, ...]


class Lead(Frozen):
    """A place with the judgements that make it a lead (or not)."""

    place: Place
    website: str | None = Field(description="Normalised website, if any")
    presence: PresenceVerdict
    phone: PhoneInfo
    category: str
    score: LeadScore
