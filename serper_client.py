import time
import requests
from config import SERPER_API_KEY

MAPS_URL = "https://google.serper.dev/maps"


def no_website(place: dict) -> bool:
    return not place.get("website", "").strip()


def search_maps(query: str, language: str = "en") -> list[dict]:
    headers = {
        "X-API-KEY": SERPER_API_KEY,
        "Content-Type": "application/json",
    }
    payload = {
        "q": query,
        "gl": "ca",
        "hl": language,
        "num": 20,
    }

    try:
        response = requests.post(MAPS_URL, headers=headers, json=payload, timeout=15)
        response.raise_for_status()
        return response.json().get("places", [])
    except requests.RequestException as e:
        print(f"  [error] Serper request failed for '{query}': {e}")
        return []


def search_all(
    keywords: dict[str, list[str]],
    cities: list[tuple[str, str]],
    delay: float = 0.5,
) -> list[dict]:
    seen_ids: set[str] = set()
    results: list[dict] = []

    def _dedup_key(place: dict) -> str:
        return place.get("placeId") or f"{place.get('title','')}-{place.get('address','')}"

    def _process(term: str, lang: str, city: str, province: str):
        query = f"{term} {city}, {province}"
        places = search_maps(query, language=lang)
        print(f"  [{lang.upper()}] '{query}' → {len(places)} results")

        for place in places:
            website = place.get("website", "").strip()
            if website:
                continue

            key = _dedup_key(place)
            if key in seen_ids:
                continue
            seen_ids.add(key)

            raw_reviews = place.get("ratingCount") or place.get("reviews", 0)
            try:
                review_count = int(str(raw_reviews).replace(",", "")) if raw_reviews else 0
            except (ValueError, TypeError):
                review_count = 0

            notes = ""
            try:
                rating = float(place.get("rating") or 0)
            except (ValueError, TypeError):
                rating = 0.0
            if review_count > 20 and rating > 4.5:
                notes = f"Great reviews ! ({rating}★, {review_count} reviews)"

            results.append({
                "name": place.get("title", ""),
                "address": place.get("address", ""),
                "phone": place.get("phoneNumber") or place.get("phone", ""),
                "category": place.get("type", ""),
                "rating": rating,
                "reviews": review_count,
                "city": city,
                "province": province,
                "search_term": term,
                "language": lang.upper(),
                "notes": notes,
            })

        time.sleep(delay)

    for city, province in cities:
        for term in keywords.get("english_terms", []):
            _process(term, "en", city, province)
        for term in keywords.get("french_terms", []):
            _process(term, "fr", city, province)

    return results
