from typing import Any

import pytest

from siteless.models import Presence
from siteless.pitch.check import problems
from siteless.pitch.facts import SUPPORTED_LANGUAGES, Channel, PitchFacts
from siteless.pitch.templates import template_pitch
from siteless.pitch.wording import WORDINGS

FACEBOOK = "The listed website (m.facebook.com) is a Facebook page, not a site the business owns."
LINKTREE = "The listed website (linktr.ee) is a link-in-bio page, not a site the business owns."


def facts(**overrides: Any) -> PitchFacts:
    values: dict[str, Any] = {
        "name": "Plomberie Laurier",
        "category": "plumber",
        "city": "Laval",
        "country": "CA",
        "rating": 4.7,
        "review_count": 132,
        "presence": Presence.NONE,
        "signals": ("No website is listed on the business profile.",),
    }
    return PitchFacts(**{**values, **overrides})


def everything(channel: Channel, language: str, **overrides: Any) -> str:
    text = template_pitch(facts(**overrides), channel, language)
    return "\n".join([text.subject, text.body, *text.talking_points])


def test_the_same_facts_always_give_the_same_pitch() -> None:
    assert template_pitch(facts(), "email", "fr") == template_pitch(facts(), "email", "fr")


def test_an_email_has_a_subject_and_a_call_has_three_points() -> None:
    email = template_pitch(facts(), "email", "en")
    call = template_pitch(facts(), "call", "en")
    assert email.subject == "A website for Plomberie Laurier"
    assert email.talking_points == []
    assert call.subject == ""
    assert len(call.talking_points) == 3


def test_a_social_only_place_is_pitched_about_its_platform() -> None:
    text = everything("email", "en", presence=Presence.SOCIAL_ONLY, signals=(FACEBOOK,))
    assert "your Facebook page" in text
    assert "doesn't link to a website" not in text


def test_an_unknown_link_is_called_another_platform_without_naming_it() -> None:
    text = everything("call", "en", presence=Presence.SOCIAL_ONLY, signals=(LINKTREE,))
    assert "another platform" in text
    assert "linktr" not in text.lower()


def test_a_place_from_openstreetmap_is_never_said_to_be_on_google_maps() -> None:
    for channel in ("email", "call"):
        text = everything(channel, "en", source="osm")
        assert "Google Maps" not in text
        assert "couldn't find a website" in text


@pytest.mark.parametrize(
    ("rating", "reviews", "expected"),
    [
        (4.7, 132, "132 reviews with an average of 4.7 stars"),
        (4.2, 8, "rate you 4.2 stars across 8 reviews"),
    ],
)
def test_good_reviews_are_praised_by_tier(rating: float, reviews: int, expected: str) -> None:
    assert expected in everything("email", "en", rating=rating, review_count=reviews)


@pytest.mark.parametrize(
    ("rating", "reviews"), [(3.9, 300), (5.0, 1), (5.0, 4), (None, 0), (None, 25)]
)
def test_weak_or_thin_reviews_are_left_out(rating: float | None, reviews: int) -> None:
    text = everything("email", "en", rating=rating, review_count=reviews)
    assert "review" not in text
    assert "star" not in text


def test_numbers_are_written_the_local_way() -> None:
    assert "1\u00a0234 avis avec une moyenne de 4,7 étoiles" in everything(
        "email", "fr", review_count=1234
    )
    assert "1.234 Bewertungen mit durchschnittlich 4,7 Sternen" in everything(
        "email", "de", review_count=1234
    )
    assert "1,234 reviews" in everything("email", "en", review_count=1234)


@pytest.mark.parametrize(
    ("language", "country", "search"),
    [
        ("fr", "CA", "« plombier Laval »"),
        ("es", "ES", "«fontanero Laval»"),
        ("es", "MX", "«plomero Laval»"),
        ("pt", "PT", "“canalizador Laval”"),
        ("pt", "BR", "“encanador Laval”"),
        ("de", "AT", "„Installateur Laval“"),
    ],
)
def test_the_search_uses_the_local_word_for_the_trade(
    language: str, country: str, search: str
) -> None:
    text = everything("email", language, country=country, rating=None, review_count=0)
    assert search in text


def test_a_trade_with_no_search_word_gets_the_general_sentence() -> None:
    text = everything("email", "en", category="other", rating=None)
    assert "“" not in text
    assert "helps people nearby find you" in text


def test_a_place_with_its_own_website_has_no_pitch() -> None:
    with pytest.raises(ValueError, match="has its own website"):
        template_pitch(facts(presence=Presence.HAS_SITE), "email", "en")


def test_every_language_is_supported_by_a_wording() -> None:
    assert set(WORDINGS) == set(SUPPORTED_LANGUAGES)


VARIANTS = [
    {},
    {"source": "osm", "rating": 3.1, "review_count": 40},
    {"presence": Presence.SOCIAL_ONLY, "signals": (FACEBOOK,), "rating": 4.1, "review_count": 9},
    {"presence": Presence.SOCIAL_ONLY, "signals": (LINKTREE,), "source": "osm", "rating": None},
    {"category": "other", "review_count": 1, "rating": 5.0},
    {"name": "Garage 2000", "city": "Saint-Jean-sur-Richelieu", "review_count": 12345},
]


@pytest.mark.parametrize("language", SUPPORTED_LANGUAGES)
@pytest.mark.parametrize("channel", ["email", "call"])
@pytest.mark.parametrize("variant", VARIANTS)
def test_every_template_passes_the_checker(
    language: str, channel: Channel, variant: dict[str, Any]
) -> None:
    place = facts(**variant)
    assert problems(template_pitch(place, channel, language), place, channel, language) == []


def test_the_platform_comes_from_the_quoted_host_only() -> None:
    assert facts(signals=(FACEBOOK,)).platform == "Facebook"
    assert facts(signals=(LINKTREE,)).platform is None
    assert facts(signals=("A Facebook page was mentioned in passing",)).platform is None
    assert facts(signals=("(notfacebook.com)",)).platform is None


def test_reviewed_wording_reads_naturally() -> None:
    assert "a fidarsi di lei" in everything("email", "it", category="other", rating=None)
    assert "Website Interessenten, sich für Sie" in everything("email", "de", rating=None)
    assert "hilft Interessenten, sich für Sie" in everything("call", "de", rating=None)
    portuguese = everything("email", "pt", source="osm", rating=4.2, review_count=8)
    assert portuguese.count("sua empresa") == 1


@pytest.mark.parametrize(
    ("language", "city", "country", "said"),
    [
        ("fr", "Laval", "CA", "à Laval"),
        ("fr", "Le Havre", "FR", "au Havre"),
        ("fr", "Les Sables-d'Olonne", "FR", "aux Sables-d'Olonne"),
        ("fr", "La Rochelle", "FR", "à La Rochelle"),
        ("it", "La Spezia", "IT", "alla Spezia"),
        ("it", "L'Aquila", "IT", "all'Aquila"),
        ("it", "Le Havre", "FR", "a Le Havre"),
        ("pt", "Porto", "PT", "no Porto"),
        ("pt", "Rio de Janeiro", "BR", "no Rio de Janeiro"),
        ("pt", "Lisboa", "PT", "em Lisboa"),
    ],
)
@pytest.mark.parametrize("channel", ["email", "call"])
def test_cities_that_take_an_article_get_it(
    language: str, city: str, country: str, said: str, channel: Channel
) -> None:
    place = facts(city=city, country=country)
    text = template_pitch(place, channel, language)
    assert said in "\n".join([text.subject, text.body, *text.talking_points])
    assert problems(text, place, channel, language) == []
