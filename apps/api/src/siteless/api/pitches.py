"""Outreach pitches over HTTP: draft one from the place's facts, read the latest (D23, D24)."""

from typing import Annotated

from fastapi import APIRouter, HTTPException, Query
from fastapi import status as http
from pydantic import BaseModel, Field

from siteless import service
from siteless.api.deps import ConnDep, SettingsDep
from siteless.api.routes import PlaceId
from siteless.db import leads as lead_store
from siteless.db import pitches as pitch_store
from siteless.db.pitches import StoredPitch
from siteless.models import Language
from siteless.pitch.facts import Channel

router = APIRouter(tags=["pitches"])


class PitchRequest(BaseModel):
    channel: Channel
    language: Language | None = Field(
        default=None,
        description="BCP-47 code; default: the first language of the plan of the latest run "
        "that found the place, else en. Unsupported languages get English, with a note.",
    )


@router.post("/places/{place_id}/pitch")
async def draft_pitch(
    place_id: PlaceId, body: PitchRequest, conn: ConnDep, settings: SettingsDep
) -> StoredPitch:
    """Draft an email or call pitch from the place's facts only; it replaces the previous one
    for that channel. Templates by default (free); the LLM when PITCH_DRAFTER allows it."""
    try:
        return await service.draft_pitch(conn, settings, place_id, body.channel, body.language)
    except service.NotFoundError as exc:
        raise HTTPException(http.HTTP_404_NOT_FOUND, str(exc)) from exc
    except service.HasWebsiteError as exc:
        raise HTTPException(http.HTTP_409_CONFLICT, str(exc)) from exc


@router.get("/places/{place_id}/pitch")
async def get_pitch(
    place_id: PlaceId, conn: ConnDep, channel: Annotated[Channel, Query()]
) -> StoredPitch:
    """The latest pitch drafted for the place on that channel."""
    pitch = await pitch_store.get_pitch(conn, place_id, channel)
    if pitch is not None:
        return pitch
    if not await lead_store.place_exists(conn, place_id):
        raise HTTPException(http.HTTP_404_NOT_FOUND, f"No place {place_id}")
    raise HTTPException(
        http.HTTP_404_NOT_FOUND,
        f"No {channel} pitch for place {place_id} yet; POST /places/{place_id}/pitch to draft one",
    )
