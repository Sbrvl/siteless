"""What a plan will cost before any paid search runs (decision D9)."""

from pydantic import BaseModel

from siteless.planner import SearchPlan

# Serper's entry pack: $50 for 50,000 credits (docs/research.md). Larger packs cost less.
SERPER_USD_PER_CREDIT = 0.001


class CostEstimate(BaseModel):
    queries: int
    credits: int
    usd: float


def estimate_cost(
    plan: SearchPlan, *, credits_per_query: int, usd_per_credit: float
) -> CostEstimate:
    queries = len(plan.queries())
    credits = queries * credits_per_query
    return CostEstimate(queries=queries, credits=credits, usd=credits * usd_per_credit)
