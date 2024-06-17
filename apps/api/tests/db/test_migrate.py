from siteless.db.migrate import apply_migrations
from siteless.db.pool import Conn


async def test_migrations_are_recorded_and_idempotent(conn: Conn) -> None:
    assert await apply_migrations(conn) == []
    cursor = await conn.execute("SELECT name FROM schema_migrations ORDER BY name")
    assert [row[0] for row in await cursor.fetchall()] == [
        "0001_init.sql",
        "0002_plans_and_lead_status.sql",
        "0003_run_scores.sql",
    ]


async def test_schema_has_core_tables(conn: Conn) -> None:
    cursor = await conn.execute(
        "SELECT table_name FROM information_schema.tables WHERE table_schema = current_schema()"
    )
    tables = {row[0] for row in await cursor.fetchall()}
    assert {"runs", "run_events", "places", "run_places", "serper_cache", "plans"} <= tables
