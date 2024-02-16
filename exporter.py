import csv
import os
from datetime import datetime

FIELDNAMES = [
    "Business name",
    "Location",
    "Niche",
    "Contact name",
    "Website",
    "Email",
    "Phone",
    "Proposed service",
    "Status",
    "Date of outreach",
    "Date of reconnection",
    "Associated files and notes",
]


def _map_lead(lead: dict, niche: str) -> dict:
    return {
        "Business name": lead.get("name", ""),
        "Location": lead.get("address", ""),
        "Niche": niche,
        "Contact name": "",
        "Website": "",
        "Email": "",
        "Phone": lead.get("phone", ""),
        "Proposed service": "",
        "Status": "",
        "Date of outreach": "",
        "Date of reconnection": "",
        "Associated files and notes": lead.get("notes", ""),
    }


def list_existing_csvs() -> list[str]:
    output_dir = "output"
    if not os.path.exists(output_dir):
        return []
    return sorted(
        f for f in os.listdir(output_dir) if f.endswith(".csv")
    )


def choose_output_file() -> str | None:
    """Prompt user to append to an existing CSV or start a new one. Returns path or None (new)."""
    existing = list_existing_csvs()
    if not existing:
        return None

    print("\n  Output file:")
    print("    0. Create a new CSV file")
    for i, fname in enumerate(existing, 1):
        print(f"    {i}. {fname}")
    choice = input("  Choice [0]: ").strip() or "0"

    try:
        idx = int(choice)
        if 1 <= idx <= len(existing):
            return os.path.join("output", existing[idx - 1])
    except ValueError:
        pass
    return None


def export_csv(leads: list[dict], niche: str, scope: str, filename: str | None = None) -> str:
    os.makedirs("output", exist_ok=True)

    if filename is None:
        timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        safe_niche = niche.lower().replace(" ", "_")
        filename = f"output/{safe_niche}_{scope}_{timestamp}.csv"

    file_exists = os.path.exists(filename)
    mode = "a" if file_exists else "w"

    with open(filename, mode, newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=FIELDNAMES)
        if not file_exists:
            writer.writeheader()
        writer.writerows([_map_lead(lead, niche) for lead in leads])

    return filename
