"""Lead exports: CSV for spreadsheets, HubSpot's company import, and JSON (decision D11)."""

import csv
import io
import json
import re
from collections.abc import Callable, Sequence
from typing import Literal

from siteless.countries import country_name
from siteless.db.leads import LeadRow, PlaceRow

BOM = "\ufeff"
_ALWAYS_ESCAPE = ("=", "@", "\t", "\r")
_E164 = re.compile(r"\+[1-9]\d{6,14}")

# Run exports carry LeadRow; list and pipeline exports carry places seen across runs.
type Column = tuple[str, Callable[[PlaceRow], object]]

CSV_COLUMNS: tuple[Column, ...] = (
    ("name", lambda lead: lead.name),
    ("category", lambda lead: lead.category),
    ("presence", lambda lead: lead.presence.value),
    ("score", lambda lead: lead.score),
    ("reasons", lambda lead: " | ".join(lead.reasons)),
    ("phone", lambda lead: lead.phone_e164 or lead.phone),
    ("website", lambda lead: lead.website),
    ("address", lambda lead: lead.address),
    ("city", lambda lead: lead.city),
    ("region", lambda lead: lead.region),
    ("country", lambda lead: lead.country),
    ("rating", lambda lead: lead.rating),
    ("review_count", lambda lead: lead.review_count),
    ("status", lambda lead: lead.status.value),
    ("note", lambda lead: lead.note),
    ("follow_up_at", lambda lead: lead.follow_up_at),
    # Only meaningful within one run: blank for places exported from a list or the pipeline.
    ("new_since_last_run", lambda lead: lead.is_new if isinstance(lead, LeadRow) else None),
    ("latitude", lambda lead: lead.lat),
    ("longitude", lambda lead: lead.lng),
    ("google_place_id", lambda lead: lead.place_id),
    ("source", lambda lead: lead.source),
    ("osm_id", lambda lead: lead.osm_id),
)

# Labels of HubSpot's default company properties, which its importer maps automatically.
HUBSPOT_COLUMNS: tuple[Column, ...] = (
    ("Company name", lambda lead: lead.name),
    ("Phone Number", lambda lead: lead.phone_e164 or lead.phone),
    ("Website URL", lambda lead: lead.website),
    ("Street Address", lambda lead: lead.address),
    ("City", lambda lead: lead.city),
    ("State/Region", lambda lead: lead.region),
    # The English name, as HubSpot's free-text property held before leads carried a code.
    ("Country/Region", lambda lead: country_name(lead.country)),
    ("Description", lambda lead: " ".join(lead.reasons)),
)


def escape_cell(value: str) -> str:
    """Stop spreadsheets from running a cell as a formula, but keep phone numbers dialable."""
    risky = value.startswith(_ALWAYS_ESCAPE) or (
        value.startswith(("+", "-")) and not _E164.fullmatch(value)
    )
    return f"'{value}" if risky else value


def _cell(value: object) -> object:
    # Only text can carry a formula; numbers we computed (such as a negative longitude) stay as is.
    return escape_cell(value) if isinstance(value, str) else value


def _write(leads: Sequence[PlaceRow], columns: Sequence[Column]) -> bytes:
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(name for name, _ in columns)
    for lead in leads:
        writer.writerow(_cell(read(lead)) for _, read in columns)
    return (BOM + buffer.getvalue()).encode("utf-8")


def to_csv(leads: Sequence[PlaceRow]) -> bytes:
    return _write(leads, CSV_COLUMNS)


def to_hubspot_csv(leads: Sequence[PlaceRow]) -> bytes:
    return _write(leads, HUBSPOT_COLUMNS)


def to_json(leads: Sequence[PlaceRow]) -> bytes:
    return json.dumps([lead.model_dump(mode="json") for lead in leads], ensure_ascii=False).encode()


ExportFormat = Literal["csv", "json", "hubspot"]
type Render = Callable[[Sequence[PlaceRow]], bytes]

# Each format's renderer, media type and file extension.
EXPORTS: dict[ExportFormat, tuple[Render, str, str]] = {
    "csv": (to_csv, "text/csv; charset=utf-8", "csv"),
    "hubspot": (to_hubspot_csv, "text/csv; charset=utf-8", "hubspot.csv"),
    "json": (to_json, "application/json", "json"),
}
