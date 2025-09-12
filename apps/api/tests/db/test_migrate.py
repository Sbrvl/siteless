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
        "0006_pipeline.sql",
        "0007_pitches.sql",
        "0008_place_source.sql",
        "0009_gazetteer.sql",
        "0010_crm.sql",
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
        "activity",
        "lists",
        "list_places",
        "pitches",
    } <= tables


async def migrate_up_to(connection: Conn, last: str) -> None:
    """Apply and record the migrations up to and including `last`, as an older release did."""
    before = [m for m in migration_files() if m.name <= last]
    await connection.execute(
        "CREATE TABLE schema_migrations (name text PRIMARY KEY, applied_at timestamptz)"
    )
    for migration in before:
        await connection.execute(migration.read_bytes())
        await connection.execute(
            "INSERT INTO schema_migrations (name) VALUES (%s)", (migration.name,)
        )


async def test_rows_stored_before_worldwide_search_are_marked_canadian(conninfo: str) -> None:
    async with await AsyncConnection.connect(conninfo, autocommit=True) as connection:
        await migrate_up_to(connection, "0003_run_scores.sql")
        await connection.execute(
            "INSERT INTO plans (niche, region, plan, estimate) VALUES ('plombier', 'Laval', "
            """'{"niche": "plombier"}', '{}')"""
        )

        assert "0004_country.sql" in await apply_migrations(connection)
        cursor = await connection.execute("SELECT country, plan->>'country' FROM plans")
        assert await cursor.fetchall() == [("CA", "CA")]


async def test_skipped_places_become_lost(conninfo: str) -> None:
    async with await AsyncConnection.connect(conninfo, autocommit=True) as connection:
        await migrate_up_to(connection, "0004_country.sql")
        for name, status in (("Plomberie Fictive", "skipped"), ("Toiture Inventée", "won")):
            await connection.execute(
                "INSERT INTO places (name, address, city, region, country, presence, category,"
                " score, status) VALUES (%s, '1 rue Fictive', 'Laval', 'QC', 'CA', 'none',"
                " 'plumber', 50, %s)",
                (name, status),
            )

        assert "0006_pipeline.sql" in await apply_migrations(connection)
        cursor = await connection.execute("SELECT name, status FROM places ORDER BY name")
        assert await cursor.fetchall() == [
            ("Plomberie Fictive", "lost"),
            ("Toiture Inventée", "won"),
        ]
