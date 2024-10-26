"""Request-scoped dependencies: settings, the connection pool, a connection, the token check."""

import hmac
from collections.abc import AsyncIterator
from typing import Annotated

import httpx2
from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from psycopg_pool import AsyncConnectionPool

from siteless.db.pool import Conn
from siteless.settings import Settings

_bearer = HTTPBearer(auto_error=False)


def get_settings(request: Request) -> Settings:
    settings: Settings = request.app.state.settings
    return settings


def get_pool(request: Request) -> AsyncConnectionPool[Conn]:
    pool: AsyncConnectionPool[Conn] = request.app.state.pool
    return pool


def get_http(request: Request) -> httpx2.AsyncClient:
    """The API's outbound HTTP client, for fetching place photos."""
    http: httpx2.AsyncClient = request.app.state.http
    return http


async def get_conn(
    pool: Annotated[AsyncConnectionPool[Conn], Depends(get_pool)],
) -> AsyncIterator[Conn]:
    async with pool.connection() as conn:
        yield conn


def require_token(
    settings: Annotated[Settings, Depends(get_settings)],
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)],
) -> None:
    """With API_TOKEN set, every request must carry it as a bearer token (decision D8)."""
    if settings.api_token is None:
        return
    expected = settings.api_token.get_secret_value().encode()
    given = credentials.credentials.encode() if credentials else b""
    if not hmac.compare_digest(given, expected):
        raise HTTPException(
            status.HTTP_401_UNAUTHORIZED,
            "Missing or wrong bearer token; send the API_TOKEN as 'Authorization: Bearer <token>'",
            headers={"WWW-Authenticate": "Bearer"},
        )


SettingsDep = Annotated[Settings, Depends(get_settings)]
PoolDep = Annotated[AsyncConnectionPool[Conn], Depends(get_pool)]
ConnDep = Annotated[Conn, Depends(get_conn)]
HttpDep = Annotated[httpx2.AsyncClient, Depends(get_http)]
