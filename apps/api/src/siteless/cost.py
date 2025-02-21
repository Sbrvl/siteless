"""What a plan will cost before any paid search runs (decision D9)."""

from pydantic import BaseModel, computed_field

from siteless.models import SourceName
from siteless.planner import SearchPlan

# Serper's entry pack: $50 for 50,000 credits (docs/research.md). Larger packs cost less.
SERPER_USD_PER_CREDIT = 0.001


def cost_label(source: SourceName, credits: int, usd: float) -> str:
    """The cost as people read it: OpenStreetMap is always free (decision D24)."""
    if source == "osm":
        return "free (OpenStreetMap)"
    if credits == 0:
        return "free"
    return f"{credits:,} credits · ${usd:.2f}"


class CostEstimate(BaseModel):
    queries: int
    credits: int
    usd: float
    source: SourceName = "serper"

    @computed_field  # type: ignore[prop-decorator]
    @property
    def label(self) -> str:
        return cost_label(self.source, self.credits, self.usd)


def estimate_cost(
    plan: SearchPlan,
    *,
    credits_per_query: int,
    usd_per_credit: float,
    source: SourceName = "serper",
) -> CostEstimate:
    queries = len(plan.queries())
    credits = queries * credits_per_query if source == "serper" else 0
    return CostEstimate(
        queries=queries, credits=credits, usd=credits * usd_per_credit, source=source
    )
