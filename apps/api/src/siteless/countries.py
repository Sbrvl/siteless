"""ISO 3166-1 alpha-2 country codes the app searches in, and their English names."""

import phonenumbers
from phonenumbers import geocoder

# phonenumbers covers ISO 3166-1 plus three telephone-only regions (Ascension, Tristan da Cunha,
# Kosovo) that Serper's gl may not take. The ISO codes it lacks (AQ, BV, GS, HM, PN, TF, UM)
# are uninhabited or nearly so, with no businesses to find.
ISO_COUNTRIES = frozenset(phonenumbers.SUPPORTED_REGIONS - {"AC", "TA", "XK"})
# Models often write UK for the United Kingdom, whose ISO code is GB.
_ALIASES = {"UK": "GB"}
# Regions that share a calling code with a larger one, so phonenumbers names the larger one.
_NAMES = {"BL": "Saint Barthélemy", "EH": "Western Sahara", "MF": "Saint Martin"}


def country_code(answer: str) -> str | None:
    """The ISO 3166-1 alpha-2 code in a model's answer, or None if it is not one."""
    code = answer.strip().upper()
    code = _ALIASES.get(code, code)
    return code if code in ISO_COUNTRIES else None


def country_name(code: str) -> str:
    """The English name of a country (Canada for CA), or the code itself if it has none."""
    if code in _NAMES:
        return _NAMES[code]
    example = phonenumbers.example_number(code)
    name = geocoder.country_name_for_number(example, "en") if example is not None else ""
    return name or code
