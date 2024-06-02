"""Replay recorded Serper responses: demo mode and tests run without a key or any spend."""

import json
from pathlib import Path
from typing import Any

import httpx2

ReplayKey = tuple[str, str, str, int]


def _replay_key(request: dict[str, Any]) -> ReplayKey:
    return (
        str(request.get("q", "")).strip().lower(),
        str(request.get("gl", "")),
        str(request.get("hl", "")),
        int(request.get("page", 1)),
    )


def _load(fixtures_dir: Path) -> dict[ReplayKey, dict[str, Any]]:
    recordings: dict[ReplayKey, dict[str, Any]] = {}
    for path in sorted(fixtures_dir.glob("*.json")):
        recording = json.loads(path.read_text(encoding="utf-8"))
        recordings[_replay_key(recording["request"])] = recording["response"]
    if not recordings:
        msg = f"No Serper fixtures (*.json) found in {fixtures_dir}"
        raise FileNotFoundError(msg)
    return recordings


def replay_transport(fixtures_dir: Path) -> httpx2.MockTransport:
    """Serve each recorded response for its exact query; unknown queries get no places."""
    recordings = _load(fixtures_dir)

    def handle(request: httpx2.Request) -> httpx2.Response:
        body = recordings.get(_replay_key(json.loads(request.content)))
        return httpx2.Response(200, json=body or {"places": [], "credits": 0})

    return httpx2.MockTransport(handle)
