import csv
import io
import json
from datetime import UTC, date, datetime

import pytest

from siteless.db.leads import LeadRow, PlaceRow
from siteless.exporters import escape_cell, to_csv, to_hubspot_csv, to_json
from siteless.models import PlaceStatus, Presence

NOW = datetime(2026, 12, 1, tzinfo=UTC)


def make_lead(**changes: object) -> LeadRow:
    lead = LeadRow(
        id=1,
        place_id="ChIJsynthetic0000000001",
        name="Plomberie Généreuse",
        address="1 rue Fictive, Laval, QC",
        city="Laval",
        region="QC",
        country="CA",
        lat=45.59,
        lng=-73.71,
        phone="(450) 555-0101",
        phone_e164="+14505550101",
        website=None,
        presence=Presence.NONE,
        signals=["No website is listed."],
        category="plumber",
        rating=4.8,
        review_count=132,
        score=88,
        reasons=["No real website.", "Has 132 Google reviews."],
        status=PlaceStatus.NEW,
        note="",
        follow_up_at=None,
        is_new=True,
        first_seen_at=NOW,
        last_seen_at=NOW,
    )
    return lead.model_copy(update=changes)


@pytest.mark.parametrize(
    ("cell", "expected"),
    [
        ('=HYPERLINK("x")', '\'=HYPERLINK("x")'),
        ("@SUM(A1)", "'@SUM(A1)"),
        ("\tcmd", "'\tcmd"),
        ("\rcmd", "'\rcmd"),
        ("+cmd|' /C calc'!A0", "'+cmd|' /C calc'!A0"),
        ("-2+3", "'-2+3"),
        ("+14505550101", "+14505550101"),
        ("Plomberie Roy", "Plomberie Roy"),
        ("", ""),
    ],
)
def test_escape_cell(cell: str, expected: str) -> None:
    assert escape_cell(cell) == expected


def read_csv(body: bytes) -> list[dict[str, str]]:
    return list(csv.DictReader(io.StringIO(body.decode("utf-8-sig"))))


def test_csv_has_a_bom_keeps_accents_and_phone_and_escapes_formulas() -> None:
    body = to_csv([make_lead(name="=1+1", note="@ appeler")])
    assert body.startswith(b"\xef\xbb\xbf")
    row = read_csv(body)[0]
    assert row["name"] == "'=1+1"
    assert row["note"] == "'@ appeler"
    assert row["phone"] == "+14505550101"
    assert row["address"] == "1 rue Fictive, Laval, QC"
    assert row["reasons"] == "No real website. | Has 132 Google reviews."
    assert row["longitude"] == "-73.71"
    assert "Généreuse" in to_csv([make_lead()]).decode("utf-8-sig")


def test_csv_has_no_comment_lines() -> None:
    lines = to_csv([make_lead()]).decode("utf-8-sig").splitlines()
    assert lines[0].startswith("name,")
    assert not any(line.startswith("#") for line in lines)


def test_hubspot_columns() -> None:
    row = read_csv(to_hubspot_csv([make_lead(name="-Roy")]))[0]
    assert row["Company name"] == "'-Roy"
    assert row["Phone Number"] == "+14505550101"
    assert row["City"] == "Laval"
    assert row["State/Region"] == "QC"
    assert row["Country/Region"] == "Canada"


def test_hubspot_country_is_the_english_name_so_earlier_imports_still_match() -> None:
    berlin = make_lead(city="Berlin", region="", country="DE", phone_e164="+493023125101")
    assert read_csv(to_hubspot_csv([berlin]))[0]["Country/Region"] == "Germany"


def test_csv_carries_the_source_and_osm_id() -> None:
    osm = make_lead(place_id=None, source="osm", osm_id="node/123")
    row = read_csv(to_csv([osm]))[0]
    assert (row["source"], row["osm_id"], row["google_place_id"]) == ("osm", "node/123", "")
    assert read_csv(to_csv([make_lead()]))[0]["source"] == "serper"


def test_csv_carries_the_country_of_each_lead() -> None:
    berlin = make_lead(city="Berlin", region="", country="DE", phone_e164="+493023125101")
    row = read_csv(to_csv([berlin]))[0]
    assert (row["city"], row["region"], row["country"]) == ("Berlin", "", "DE")
    assert row["phone"] == "+493023125101"


@pytest.mark.parametrize(
    ("e164", "shown"),
    [
        ("+14505550101", "+1 450-555-0101"),
        ("+493023125101", "+49 30 23125101"),
        ("+81660000000", "+81 6-6000-0000"),
        (None, None),
    ],
)
def test_phone_is_shown_in_international_format(e164: str | None, shown: str | None) -> None:
    lead = make_lead(phone_e164=e164)
    assert lead.phone_display == shown
    assert json.loads(to_json([lead]))[0]["phone_display"] == shown


def test_json_is_the_api_schema() -> None:
    leads = json.loads(to_json([make_lead(name="=1+1")]))
    assert leads[0]["name"] == "=1+1"
    assert leads[0]["is_new"] is True


def test_csv_carries_status_and_follow_up() -> None:
    lead = make_lead(status=PlaceStatus.MEETING, follow_up_at=date(2026, 12, 21))
    row = read_csv(to_csv([lead]))[0]
    assert (row["status"], row["follow_up_at"]) == ("meeting", "2026-12-21")
    assert read_csv(to_csv([make_lead()]))[0]["follow_up_at"] == ""


def test_places_outside_a_run_export_with_a_blank_new_since_last_run() -> None:
    place = PlaceRow.model_validate(make_lead().model_dump(exclude={"is_new"}))
    for render in (to_csv, to_hubspot_csv):
        assert read_csv(render([place]))[0]
    assert read_csv(to_csv([place]))[0]["new_since_last_run"] == ""
    assert "is_new" not in json.loads(to_json([place]))[0]
