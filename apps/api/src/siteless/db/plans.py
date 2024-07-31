"""Plans are stored when made, so a run can be started later from exactly what was priced."""

from datetime import datetime
from uuid import UUID

from psycopg.rows import class_row
from psycopg.types.json import Jsonb
from pydantic import BaseModel

from siteless.cost import CostEstimate
from siteless.db.pool import Conn
from siteless.planner import SearchPlan


class StoredPlan(BaseModel):
    id: UUID
    niche: str
    region: str
    country: str
    plan: SearchPlan
    estimate: CostEstimate
    created_at: datetime


async def save_plan(conn: Conn, plan: SearchPlan, estimate: CostEstimate) -> StoredPlan:
    async with conn.cursor(row_factory=class_row(StoredPlan)) as cursor:
        await cursor.execute(
            """
            INSERT INTO plans (niche, region, country, plan, estimate)
            VALUES (%s, %s, %s, %s, %s)
            RETURNING *
            """,
            (
                plan.niche,
                plan.region,
                plan.country,
                Jsonb(plan.model_dump()),
                Jsonb(estimate.model_dump()),
            ),
        )
        stored = await cursor.fetchone()
    assert stored is not None
    return stored


async def get_plan(conn: Conn, plan_id: UUID) -> StoredPlan | None:
    async with conn.cursor(row_factory=class_row(StoredPlan)) as cursor:
        await cursor.execute("SELECT * FROM plans WHERE id = %s", (plan_id,))
        return await cursor.fetchone()
