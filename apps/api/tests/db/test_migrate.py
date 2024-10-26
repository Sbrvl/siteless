from psycopg import AsyncConnection

from siteless.db.migrate import apply_migrations, migration_files
from siteless.db.pool import Conn


async def test_migrations_are_recorded_and_idempotent(conn: Conn) -> None:
    assert await apply_migrations(conn) == []
    cursor = await conn.execute("SELECT name FROM schema_migrations ORDER BY name")
    assert [row[0] for row in await cursor.fetchall()] == [
        "0001_init.sql",
        "0002_plans_and_lead_status.sql",
        "0003_run_scores.sql",
        "0004_country.sql",
        "0005_place_details.sql",
        "0008_place_source.sql",
    ]


async def test_schema_has_core_tables(conn: Conn) -> None:
    cursor = await conn.execute(
        "SELECT table_name FROM information_schema.tables WHERE table_schema = current_schema()"
    )
    tables = {row[0] for row in await cursor.fetchall()}
    assert {
        "runs",
        "run_events",
        "places",
        "run_places",
        "serper_cache",
        "plans",
        "place_photos",
    } <= tables


async def test_rows_stored_before_worldwide_search_are_marked_canadian(conninfo: str) -> None:
    async with await AsyncConnection.connect(conninfo, autocommit=True) as connection:
        before, later = migration_files()[:3], migration_files()[3:]
        for migration in before:
            await connection.execute(migration.read_bytes())
        await connection.execute(
            "CREATE TABLE schema_migrations (name text PRIMARY KEY, applied_at timestamptz)"
        )
        for migration in before:
            await connection.execute(
                "INSERT INTO schema_migrations (name) VALUES (%s)", (migration.name,)
            )
        await connection.execute(
            "INSERT INTO plans (niche, region, plan, estimate) VALUES ('plombier', 'Laval', "
            """'{"niche": "plombier"}', '{}')"""
        )

        assert await apply_migrations(connection) == [m.name for m in later]
        cursor = await connection.execute("SELECT country, plan->>'country' FROM plans")
        assert await cursor.fetchall() == [("CA", "CA")]
