"""Request and response bodies; the web client is generated from the OpenAPI schema they make."""

import re
from datetime import date, datetime
from typing import Annotated, Any, Literal, Self
from uuid import UUID

from pydantic import (
    BaseModel,
    BeforeValidator,
    Field,
    GetJsonSchemaHandler,
    model_validator,
)
from pydantic_core import CoreSchema

from siteless.cost import CostEstimate
from siteless.db.activity import CallOutcome
from siteless.db.leads import Center, LeadCounts, normalise_status
from siteless.db.lists import ListName
from siteless.db.queue import RunStatus
from siteless.models import Area, PlaceStatus, SourceName
from siteless.planner import SearchPlan, Where
from siteless.runner import RunCost


class PlanRequest(BaseModel):
    """A niche and exactly one of: a region by name, or an area on the map."""

    niche: str = Field(min_length=1, max_length=100, examples=["plumber"])
    region: str | None = Field(
        default=None,
        min_length=1,
        max_length=100,
        description="Where to search, in any language: a city, area or country",
        examples=["Montreal", "Osaka", "São Paulo, Brazil"],
    )
    area: Area | None = Field(
        default=None,
        description="Or a circle on the map to search around (radius 0.5 to 50 km); the "
        "planner names it and finds its country and languages",
    )

    @model_validator(mode="after")
    def _one_place(self) -> "PlanRequest":
        if (self.region is None) == (self.area is None):
            msg = "give either region (a place name) or area ({lat, lng, radius_km}), not both"
            raise ValueError(msg)
        return self

    @property
    def where(self) -> Where:
        return self.area if self.area is not None else str(self.region)


class RunRequest(BaseModel):
    plan_id: UUID


class RunOut(BaseModel):
    id: UUID
    plan_id: UUID | None
    niche: str
    region: str
    country: str = Field(description="ISO 3166-1 alpha-2 code the planner resolved the region to")
    status: RunStatus
    plan: SearchPlan
    estimate: CostEstimate
    cost: RunCost | None
    cancel_requested: bool
    error: str | None
    created_at: datetime
    started_at: datetime | None
    finished_at: datetime | None
    leads: int = Field(default=0, description="Leads stored for this run so far")
    new_leads: int = Field(default=0, description="Of those, places no earlier run had found")
    counts: LeadCounts = Field(default_factory=LeadCounts)
    center: Center | None = Field(
        default=None, description="Mean position of the leads with coordinates; null if none"
    )


def _skipped_is_lost(value: object) -> object:
    return normalise_status(value) if value == "skipped" else value


class _DocumentSkipped:
    """Lists the old "skipped" next to the statuses in OpenAPI, marked deprecated."""

    @classmethod
    def __get_pydantic_json_schema__(
        cls, core_schema: CoreSchema, handler: GetJsonSchemaHandler
    ) -> dict[str, Any]:
        skipped = {
            "type": "string",
            "const": "skipped",
            "deprecated": True,
            "description": "Deprecated alias of lost, accepted for one release; never returned",
        }
        return {"anyOf": [handler(core_schema), skipped]}


def _strict_iso_date(value: object) -> object:
    """Only YYYY-MM-DD: pydantic's lax date would also read numbers as Unix timestamps."""
    if isinstance(value, date):
        return value
    if not isinstance(value, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
        raise ValueError("must be a date written YYYY-MM-DD")
    return date.fromisoformat(value)


IsoDate = Annotated[date, BeforeValidator(_strict_iso_date)]

# A status sent by a client; "skipped" (the name before D20) is read as "lost".
StatusInput = Annotated[PlaceStatus, BeforeValidator(_skipped_is_lost), _DocumentSkipped()]

PlaceIds = Annotated[
    list[Annotated[int, Field(ge=1, le=2**63 - 1)]],
    Field(min_length=1, max_length=500, description="Place ids, from a lead's id"),
]

FOLLOW_UP = "Date to get back to the place; null clears it, leaving it out keeps it"


IN_CRM = "true adds the place to the CRM, false takes it out (on its own); any change adds it"


def _removal_alone(fields: set[str], in_crm: bool | None) -> None:
    if in_crm is False and fields - {"in_crm", "ids"}:
        raise ValueError("Take places out of the CRM on its own, without other changes")


class PlaceUpdate(BaseModel):
    status: StatusInput | None = None
    note: str | None = Field(default=None, max_length=2000)
    follow_up_at: date | None = Field(default=None, description=FOLLOW_UP)
    in_crm: bool | None = Field(default=None, description=IN_CRM)

    @model_validator(mode="after")
    def _removes_alone(self) -> Self:
        _removal_alone(self.model_fields_set, self.in_crm)
        return self


class BulkPlaceUpdate(BaseModel):
    ids: PlaceIds
    status: StatusInput | None = None
    follow_up_at: date | None = Field(default=None, description=FOLLOW_UP)
    in_crm: bool | None = Field(default=None, description=IN_CRM)

    @model_validator(mode="after")
    def _changes_something(self) -> Self:
        if not {"status", "follow_up_at", "in_crm"} & self.model_fields_set:
            raise ValueError("Send a status, a follow_up_at or in_crm")
        _removal_alone(self.model_fields_set, self.in_crm)
        return self


class CallLog(BaseModel):
    kind: Literal["call"]
    outcome: CallOutcome
    note: str = Field(default="", max_length=2000)


class ListCreate(BaseModel):
    name: ListName = Field(description="1 to 80 characters, unique ignoring case")


class PlaceSelection(BaseModel):
    ids: PlaceIds


class ExportSelection(BaseModel):
    """Ids in a body, so a large selection fits: a URL tops out at roughly 8 to 16 KB."""

    ids: list[Annotated[int, Field(ge=1, le=2**63 - 1)]] = Field(
        min_length=1, max_length=100_000, description="Place ids to export, from a lead's id"
    )
    crm: bool = Field(
        default=True,
        description="Only places in the CRM (the default); false: any place, as in Find",
    )


class Keys(BaseModel):
    serper: bool
    llm: bool


class GazetteerStatus(BaseModel):
    state: Literal["loaded", "loading", "missing"] = Field(
        description="The free planner's city database: loaded, being downloaded and loaded "
        "(`siteless gazetteer load`), or missing"
    )
    cities: int = Field(description="Cities loaded; 0 until it is loaded")


class Limits(BaseModel):
    run_max_usd: float = Field(description="RUN_MAX_USD: the most a live run may be estimated at")
    run_max_queries: int = Field(description="RUN_MAX_QUERIES: plans are capped to this many")
    serper_rps: float = Field(description="SERPER_RPS: Serper requests per second")


class DemoSearch(BaseModel):
    niche: str
    region: str


class Health(BaseModel):
    mode: Literal["demo", "live"]
    planner: Literal["demo", "llm", "deterministic"] = Field(
        description="What plans searches: recorded demo plans, the LLM, or the free planner "
        "(GeoNames gazetteer, CC BY 4.0, and the bundled trade dictionary)"
    )
    place_source: SourceName = Field(
        description="Where runs get places: serper (Google Maps, paid) or osm (OpenStreetMap, free)"
    )
    keys: Keys = Field(description="Which keys the server has; never their values")
    gazetteer: GazetteerStatus
    limits: Limits
    version: str
    demo_searches: list[DemoSearch] = Field(
        default_factory=list,
        description="The searches demo mode has recorded plans for; empty in live mode",
    )
