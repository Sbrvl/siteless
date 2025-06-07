"""Build the FastAPI app: pool and migrations in the lifespan, CORS for the web app only."""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from importlib.metadata import version

import httpx2
from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from siteless.api import crm, pitches, routes, sse
from siteless.api.deps import require_token
from siteless.db.migrate import apply_migrations
from siteless.db.pool import create_pool
from siteless.settings import Settings


def create_app(
    settings: Settings, *, photo_transport: httpx2.AsyncBaseTransport | None = None
) -> FastAPI:
    """The API; `photo_transport` replaces the network for place photos in tests."""

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        async with (
            create_pool(settings.database_url) as pool,
            httpx2.AsyncClient(transport=photo_transport) as http,
        ):
            async with pool.connection() as conn:
                await apply_migrations(conn)
            app.state.pool = pool
            app.state.http = http
            yield

    app = FastAPI(title="siteless", version=version("siteless"), lifespan=lifespan)
    app.state.settings = settings
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[settings.web_origin],
        allow_methods=["GET", "POST", "PATCH", "DELETE"],
        allow_headers=["Authorization", "Content-Type", "Last-Event-ID"],
    )
    app.include_router(routes.public)
    protected = [Depends(require_token)]
    app.include_router(routes.router, dependencies=protected)
    app.include_router(sse.router, dependencies=protected)
    app.include_router(crm.router, dependencies=protected)
    app.include_router(pitches.router, dependencies=protected)
    return app
