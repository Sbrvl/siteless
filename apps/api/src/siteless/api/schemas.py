"""Request and response bodies; the web client is generated from the OpenAPI schema they make."""

from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field

from siteless.cost import CostEstimate
from siteless.db.leads import Center, LeadCounts, PlaceStatus
from siteless.db.queue import RunStatus
from siteless.models import SourceName
from siteless.planner import SearchPlan
from siteless.runner import RunCost


class PlanRequest(BaseModel):
    niche: str = Field(min_length=1, max_length=100, examples=["plumber"])
    region: str = Field(
        min_length=1,
        max_length=100,
        description="Where to search, in any language: a city, area or country",
        examples=["Montreal", "Osaka", "São Paulo, Brazil"],
    )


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


class PlaceUpdate(BaseModel):
    status: PlaceStatus | None = None
    note: str | None = Field(default=None, max_length=2000)


class BulkStatusUpdate(BaseModel):
    ids: list[int] = Field(min_length=1, max_length=500, description="Place ids, from a lead's id")
    status: PlaceStatus


class Keys(BaseModel):
    serper: bool
    llm: bool


class Limits(BaseModel):
    run_max_usd: float = Field(description="RUN_MAX_USD: the most a live run may be estimated at")
    run_max_queries: int = Field(description="RUN_MAX_QUERIES: plans are capped to this many")
    serper_rps: float = Field(description="SERPER_RPS: Serper requests per second")


class DemoSearch(BaseModel):
    niche: str
    region: str


class Health(BaseModel):
    mode: Literal["demo", "live"]
    place_source: SourceName = Field(
        description="Where runs get places: serper (Google Maps, paid) or osm (OpenStreetMap, free)"
    )
    keys: Keys = Field(description="Which keys the server has; never their values")
    limits: Limits
    version: str
    demo_searches: list[DemoSearch] = Field(
        default_factory=list,
        description="The searches demo mode has recorded plans for; empty in live mode",
    )
