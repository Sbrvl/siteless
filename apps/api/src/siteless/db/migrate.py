"""Apply the numbered SQL files in migrations/ once each, in order."""

from importlib.resources import files
from importlib.resources.abc import Traversable

from siteless.db.pool import Conn

# Serialises concurrent migrators (api and worker starting together).
LOCK_ID = 7_401_265_118

CREATE_LEDGER = b"""
CREATE TABLE IF NOT EXISTS schema_migrations (
    name       text PRIMARY KEY,
    applied_at timestamptz NOT NULL DEFAULT now()
)
"""


def migration_files() -> list[Traversable]:
    folder = files("siteless.db") / "migrations"
    return sorted(
        (entry for entry in folder.iterdir() if entry.name.endswith(".sql")),
        key=lambda entry: entry.name,
    )


async def apply_migrations(conn: Conn) -> list[str]:
    """Return the names of the migrations applied by this call."""
    applied: list[str] = []
    for migration in migration_files():
        async with conn.transaction():
            await conn.execute("SELECT pg_advisory_xact_lock(%s)", (LOCK_ID,))
            await conn.execute(CREATE_LEDGER)
            cursor = await conn.execute(
                "SELECT 1 FROM schema_migrations WHERE name = %s", (migration.name,)
            )
            if await cursor.fetchone() is not None:
                continue
            await conn.execute(migration.read_bytes())
            await conn.execute(
                "INSERT INTO schema_migrations (name) VALUES (%s)", (migration.name,)
            )
            applied.append(migration.name)
    return applied
