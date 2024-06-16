"""The async connection pool every database caller borrows from."""

from psycopg import AsyncConnection
from psycopg.rows import TupleRow
from psycopg_pool import AsyncConnectionPool

type Conn = AsyncConnection[TupleRow]


def create_pool(url: str, *, max_size: int = 10) -> AsyncConnectionPool[Conn]:
    """Open it with `async with create_pool(url) as pool:` or `await pool.open()`."""
    return AsyncConnectionPool(
        url, min_size=1, max_size=max_size, open=False, kwargs={"autocommit": True}
    )
