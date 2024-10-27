"""Turn a raw place into a lead: normalised website, presence, phone, category and score."""

import math
from typing import Literal

import phonenumbers
from phonenumbers import NumberParseException, PhoneNumberFormat, PhoneNumberType

from siteless.categories import OTHER, normalise_category
from siteless.models import Lead, LeadScore, PhoneInfo, Place, Presence, PresenceVerdict
from siteless.presence import classify_presence, normalise_website

PhoneKind = Literal["mobile", "fixed", "unknown"]
# North American numbers report FIXED_LINE_OR_MOBILE, which stays "unknown".
_PHONE_KINDS: dict[int, PhoneKind] = {
    PhoneNumberType.MOBILE: "mobile",
    PhoneNumberType.FIXED_LINE: "fixed",
}
_PRESENCE_POINTS = {Presence.NONE: 50, Presence.SOCIAL_ONLY: 35, Presence.HAS_SITE: 0}
_PRESENCE_REASONS = {
    Presence.NONE: "No real website, the strongest sign the business needs one.",
    Presence.SOCIAL_ONLY: "Only a social, directory or booking page, so a real website would help.",
    Presence.HAS_SITE: "Already has its own website, so it is unlikely to need one.",
}
_REVIEW_POINTS = 25
_REVIEWS_FOR_FULL_POINTS = 200
_PHONE_POINTS = 10
_CATEGORY_POINTS = 5
# A business with its own site keeps only a tenth of its other points, so it stays near zero.
_HAS_SITE_DIVISOR = 10
# A place outside the searched niche keeps half its score.
_OFF_NICHE_DIVISOR = 2


def normalise_phone(raw: str | None, country: str) -> PhoneInfo:
    """Parse a listed phone number into E.164; national numbers are read in `country` (ISO)."""
    try:
        number = phonenumbers.parse(raw or "", country)
    except NumberParseException:
        return PhoneInfo(e164=None, valid=False)
    if not phonenumbers.is_valid_number(number):
        return PhoneInfo(e164=None, valid=False)
    kind: PhoneKind = _PHONE_KINDS.get(phonenumbers.number_type(number), "unknown")
    return PhoneInfo(
        e164=phonenumbers.format_number(number, PhoneNumberFormat.E164),
        valid=True,
        kind=kind,
    )


def score_lead(
    place: Place,
    presence: PresenceVerdict,
    phone: PhoneInfo,
    category: str,
    *,
    niche_category: str = OTHER,
) -> LeadScore:
    """Score 0 to 100 how good a website-sales lead this place is, with one sentence per factor.

    With a `niche_category`, a place of another category keeps a fraction of its score, so
    off-category results sink in the list instead of disappearing.
    """
    factors = [
        _review_factor(place),
        _rating_factor(place.rating),
        _phone_factor(phone),
        _category_factor(category),
    ]
    other_points = sum(points for points, _ in factors)
    if presence.label is Presence.HAS_SITE:
        other_points //= _HAS_SITE_DIVISOR
    score = min(100, _PRESENCE_POINTS[presence.label] + other_points)
    reasons = (_PRESENCE_REASONS[presence.label], *(reason for _, reason in factors if reason))
    if niche_category != OTHER and category != niche_category:
        score //= _OFF_NICHE_DIVISOR
        reasons = (*reasons, _off_niche_reason(category, niche_category))
    return LeadScore(score=score, reasons=reasons)


def enrich(place: Place, *, niche_category: str = OTHER) -> Lead:
    presence = classify_presence(place.website, source=place.source)
    phone = normalise_phone(place.phone, place.source_query.country)
    category = normalise_category(place.types)
    return Lead(
        place=place,
        website=normalise_website(place.website),
        presence=presence,
        phone=phone,
        category=category,
        score=score_lead(place, presence, phone, category, niche_category=niche_category),
    )


def _off_niche_reason(category: str, niche_category: str) -> str:
    listed = "an unrecognised category" if category == OTHER else category.replace("_", " ")
    wanted = niche_category.replace("_", " ")
    return f"Listed as {listed}, not {wanted}, so it may not match this search."


def _review_factor(place: Place) -> tuple[int, str]:
    if place.source == "osm":
        return 0, "OpenStreetMap has no reviews, so demand is unknown."
    review_count = place.review_count
    if review_count <= 0:
        return 0, "No Google reviews yet, so demand is unproven."
    share = min(1.0, math.log1p(review_count) / math.log1p(_REVIEWS_FOR_FULL_POINTS))
    noun = "review" if review_count == 1 else "reviews"
    return round(
        _REVIEW_POINTS * share
    ), f"Has {review_count} Google {noun}, a sign of real customers."


def _rating_factor(rating: float | None) -> tuple[int, str]:
    if rating is None:
        return 0, ""
    if rating >= 4.5:
        return 10, f"A {rating:.1f} star rating shows customers like it."
    if rating >= 4.0:
        return 7, f"A {rating:.1f} star rating shows customers mostly like it."
    if rating >= 3.5:
        return 3, f"A {rating:.1f} star rating is only fair."
    return 0, f"A low {rating:.1f} star rating makes it a harder sell."


def _phone_factor(phone: PhoneInfo) -> tuple[int, str]:
    if phone.valid:
        return _PHONE_POINTS, "A valid phone number makes it easy to call."
    return 0, "No valid phone number, so it is harder to reach."


def _category_factor(category: str) -> tuple[int, str]:
    if category == OTHER:
        return 0, ""
    label = category.replace("_", " ")
    return _CATEGORY_POINTS, f"Its category ({label}) is a common buyer of small-business websites."
