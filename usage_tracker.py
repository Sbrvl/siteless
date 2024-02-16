import json
import os

USAGE_FILE = ".serper_usage.json"
TOTAL_LIMIT = 2400


def load() -> int:
    if os.path.exists(USAGE_FILE):
        with open(USAGE_FILE) as f:
            return json.load(f).get("used", 0)
    return 0


def increment(count: int) -> int:
    used = load() + count
    with open(USAGE_FILE, "w") as f:
        json.dump({"used": used}, f)
    return used


def remaining() -> int:
    return max(0, TOTAL_LIMIT - load())
