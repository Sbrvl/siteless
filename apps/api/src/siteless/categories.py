"""Map Google place types (English or French, labels or snake_case ids) to a short category list."""

import unicodedata
from collections.abc import Iterable

OTHER = "other"

# Checked in order, first match wins, so narrower categories come before broader ones
# (barber before hair salon, nail salon before beauty spa). Keywords are accent-free lowercase.
_CATEGORY_KEYWORDS: tuple[tuple[str, tuple[str, ...]], ...] = (
    ("plumber", ("plumb", "plombier", "plomberie")),
    ("electrician", ("electrician", "electrical", "electricien")),
    ("hvac", ("hvac", "heating", "air conditioning", "chauffage", "climatisation")),
    ("roofer", ("roofer", "roofing", "couvreur", "toiture")),
    ("locksmith", ("locksmith", "serrurier")),
    ("painter", ("painter", "painting", "peintre")),
    ("landscaper", ("landscap", "lawn", "paysag", "deneigement", "snow removal")),
    ("cleaning", ("cleaning", "cleaner", "janitorial", "menage", "nettoyage", "entretien menager")),
    ("moving", ("moving", "mover", "demenage")),
    (
        "contractor",
        ("contractor", "construction", "renovation", "entrepreneur", "carpenter", "menuis"),
    ),
    (
        "auto_repair",
        ("auto repair", "car repair", "mechanic", "garage automobile", "mecanique", "auto body"),
    ),
    ("barber", ("barber", "barbier")),
    ("nail_salon", ("nail", "nails", "manucure", "ongle")),
    ("hair_salon", ("hair", "hairdresser", "coiffure", "coiffeur")),
    ("beauty_spa", ("beauty", "spa", "esthetic", "esthetique", "massage", "beaute")),
    ("cafe", ("cafe", "coffee")),
    ("bakery", ("bakery", "boulangerie", "patisserie", "pastry")),
    ("bar", ("bar", "pub", "brasserie", "brewery")),
    (
        "restaurant",
        ("restaurant", "pizza", "pizzeria", "sushi", "bistro", "diner", "traiteur", "caterer"),
    ),
    ("dentist", ("dentist", "dental", "dentaire", "dentiste")),
    ("physiotherapy", ("physio", "chiropract", "osteopath", "kinesi")),
    ("veterinarian", ("veterinar", "veterinaire", "animal hospital")),
    ("pet_grooming", ("pet groom", "toilettage", "dog groom")),
    ("clinic", ("clinic", "clinique", "doctor", "medecin", "medical")),
    ("fitness", ("gym", "fitness", "yoga", "pilates", "entrainement", "crossfit")),
    ("lawyer", ("lawyer", "attorney", "avocat", "notaire", "notary")),
    ("accountant", ("accountant", "accounting", "comptable", "bookkeep", "tax prep")),
    ("real_estate", ("real estate", "realtor", "immobili", "courtier immobilier")),
    ("photographer", ("photograph",)),
    ("retail", ("store", "shop", "boutique", "magasin", "fleuriste", "florist")),
)

CATEGORIES = tuple(category for category, _ in _CATEGORY_KEYWORDS)


def normalise_category(types: Iterable[str]) -> str:
    """Return the category of the first type that matches the table, or "other"."""
    for place_type in types:
        text = _fold(place_type)
        for category, keywords in _CATEGORY_KEYWORDS:
            if any(_contains_word_start(text, keyword) for keyword in keywords):
                return category
    return OTHER


def _fold(text: str) -> str:
    # Punctuation becomes a space so elided articles split off: "d'ongles" reads "d ongles".
    decomposed = unicodedata.normalize("NFKD", text.casefold())
    return "".join(
        char if char.isalnum() else " " for char in decomposed if not unicodedata.combining(char)
    )


def _contains_word_start(text: str, keyword: str) -> bool:
    # Keywords match at a word start ("plomb" finds "plomberie"); short ones must be whole words
    # so "bar" does not find "barbier" and "spa" does not find "spaghetti".
    padded = f" {text} "
    return f" {keyword} " in padded if len(keyword) <= 4 else f" {keyword}" in padded
