import pytest

from siteless.categories import OTHER, normalise_category
from siteless.enrich import enrich, normalise_phone, score_lead
from siteless.models import PhoneInfo, Place, Presence, PresenceVerdict, SearchQuery

QUERY = SearchQuery(term="plombier", city="Montréal", region="QC", country="CA", language="fr")
NO_SITE = PresenceVerdict(label=Presence.NONE, signals=("No website is listed.",))
SOCIAL = PresenceVerdict(label=Presence.SOCIAL_ONLY, signals=("Only a Facebook page.",))
HAS_SITE = PresenceVerdict(label=Presence.HAS_SITE, signals=("Owns a site.",))
VALID_PHONE = PhoneInfo(e164="+15145550123", valid=True)
NO_PHONE = PhoneInfo(e164=None, valid=False)


def make_place(
    *,
    review_count: int = 0,
    rating: float | None = None,
    website: str | None = None,
    phone: str | None = None,
    types: tuple[str, ...] = ("Plombier",),
) -> Place:
    return Place(
        place_id="fixture-place-1",
        name="Plomberie Exemple",
        address="123 rue Fictive, Montréal, QC",
        phone=phone,
        website=website,
        types=types,
        rating=rating,
        review_count=review_count,
        source_query=QUERY,
    )


@pytest.mark.parametrize(
    ("raw", "e164"),
    [
        ("514-555-0123", "+15145550123"),
        ("(514) 555-0199", "+15145550199"),
        ("+1 438 555 0142", "+14385550142"),
        ("1-613-555-0100", "+16135550100"),
        ("+33 1 55 55 01 23", "+33155550123"),
    ],
)
def test_normalise_phone_valid(raw: str, e164: str) -> None:
    info = normalise_phone(raw, "CA")
    assert info.valid
    assert info.e164 == e164


@pytest.mark.parametrize("raw", [None, "", "   ", "abc", "555-1234", "0", "+1 999 555 0123"])
def test_normalise_phone_invalid(raw: str | None) -> None:
    info = normalise_phone(raw, "CA")
    assert not info.valid
    assert info.e164 is None
    assert info.kind == "unknown"


def test_normalise_phone_north_american_kind_is_unknown() -> None:
    # NANP numbers do not reveal mobile vs fixed line.
    assert normalise_phone("514-555-0123", "CA").kind == "unknown"


@pytest.mark.parametrize(
    ("raw", "country", "e164"),
    [
        ("01 55 55 01 23", "FR", "+33155550123"),
        ("030 23125 101", "DE", "+493023125101"),
        ("06-6000-0000", "JP", "+81660000000"),
        ("0161 496 0000", "GB", "+441614960000"),
    ],
)
def test_normalise_phone_reads_national_numbers_in_the_query_country(
    raw: str, country: str, e164: str
) -> None:
    assert normalise_phone(raw, country).e164 == e164


def test_the_same_national_number_means_different_things_in_different_countries() -> None:
    assert normalise_phone("030 23125 101", "DE").valid
    assert not normalise_phone("030 23125 101", "CA").valid


def test_enrich_parses_the_phone_in_the_country_searched() -> None:
    berlin = SearchQuery(term="Klempner", city="Berlin", country="DE", language="de")
    place = make_place(phone="030 23125 101").model_copy(update={"source_query": berlin})

    assert enrich(place).phone.e164 == "+493023125101"


@pytest.mark.parametrize(
    ("types", "category"),
    [
        (("Plumber",), "plumber"),
        (("Plombier",), "plumber"),
        (("plumbing_contractor",), "plumber"),
        (("Electrician",), "electrician"),
        (("Électricien",), "electrician"),
        (("Hair salon",), "hair_salon"),
        (("Salon de coiffure",), "hair_salon"),
        (("Barber shop",), "barber"),
        (("Barbier",), "barber"),
        (("Restaurant",), "restaurant"),
        (("Restaurant italien",), "restaurant"),
        (("Pizzeria",), "restaurant"),
        (("Spaghetti house",), OTHER),
        (("Bar à vin",), "bar"),
        (("Boulangerie",), "bakery"),
        (("Dentiste",), "dentist"),
        (("Auto repair shop",), "auto_repair"),
        (("Garage automobile",), "auto_repair"),
        (("Serrurier",), "locksmith"),
        (("Couvreur",), "roofer"),
        (("Paysagiste",), "landscaper"),
        (("Nail salon",), "nail_salon"),
        (("Salon de manucure",), "nail_salon"),
        (("Physiotherapist",), "physiotherapy"),
        (("Vétérinaire",), "veterinarian"),
        (("Gym",), "fitness"),
        (("Unknown thing", "Café"), "cafe"),
        (("Hairdresser",), "hair_salon"),
        (("Nails",), "nail_salon"),
        (("Salon d'ongles",), "nail_salon"),
        (("Salon d\u2019ongles",), "nail_salon"),
        (("Salon d'esthétique",), "beauty_spa"),
        (("Courtier d'assurances",), OTHER),
        (("Courtier immobilier",), "real_estate"),
        (("Garage door supplier",), OTHER),
        (("Unknown thing",), OTHER),
        ((), OTHER),
    ],
)
def test_normalise_category(types: tuple[str, ...], category: str) -> None:
    assert normalise_category(types) == category


def test_score_ranks_presence_none_above_social_above_site() -> None:
    place = make_place(review_count=40, rating=4.6)
    none = score_lead(place, NO_SITE, VALID_PHONE, "plumber").score
    social = score_lead(place, SOCIAL, VALID_PHONE, "plumber").score
    site = score_lead(place, HAS_SITE, VALID_PHONE, "plumber").score
    assert none > social > site
    assert site <= 10


def test_busy_well_rated_business_without_site_scores_high() -> None:
    assert (
        score_lead(make_place(review_count=250, rating=4.8), NO_SITE, VALID_PHONE, "plumber").score
        >= 90
    )


def test_score_is_monotonic_in_review_count() -> None:
    scores = [
        score_lead(make_place(review_count=n, rating=4.5), presence, VALID_PHONE, "plumber").score
        for presence in (NO_SITE, SOCIAL, HAS_SITE)
        for n in (0, 1, 5, 20, 100, 500, 5000)
    ]
    for start in (0, 7, 14):
        chunk = scores[start : start + 7]
        assert chunk == sorted(chunk)
    assert scores[6] > scores[0]


def test_good_rating_and_valid_phone_raise_the_score() -> None:
    place = make_place(review_count=30, rating=4.7)
    low_rated = make_place(review_count=30, rating=2.5)
    assert (
        score_lead(place, NO_SITE, VALID_PHONE, "plumber").score
        > score_lead(low_rated, NO_SITE, VALID_PHONE, "plumber").score
    )
    assert (
        score_lead(place, NO_SITE, VALID_PHONE, "plumber").score
        > score_lead(place, NO_SITE, NO_PHONE, "plumber").score
    )


@pytest.mark.parametrize("presence", [NO_SITE, SOCIAL, HAS_SITE])
@pytest.mark.parametrize("phone", [VALID_PHONE, NO_PHONE])
@pytest.mark.parametrize("review_count", [0, 12, 900])
def test_score_is_bounded_with_sentence_reasons(
    presence: PresenceVerdict, phone: PhoneInfo, review_count: int
) -> None:
    result = score_lead(make_place(review_count=review_count), presence, phone, "plumber")
    assert 0 <= result.score <= 100
    assert result.reasons
    assert all(reason.endswith(".") and reason[0].isupper() for reason in result.reasons)


def test_score_is_deterministic() -> None:
    place = make_place(review_count=33, rating=4.1)
    assert score_lead(place, SOCIAL, VALID_PHONE, "plumber") == score_lead(
        place, SOCIAL, VALID_PHONE, "plumber"
    )


def test_enrich_builds_a_lead() -> None:
    place = make_place(
        review_count=80,
        rating=4.7,
        website="https://www.google.com/url?q=https://www.facebook.com/plomberieexemple",
        phone="(514) 555-0123",
    )
    lead = enrich(place)
    assert lead.place == place
    assert lead.website == "https://www.facebook.com/plomberieexemple"
    assert lead.presence.label is Presence.SOCIAL_ONLY
    assert lead.phone.e164 == "+15145550123"
    assert lead.category == "plumber"
    assert lead.score == score_lead(place, lead.presence, lead.phone, lead.category)


def test_enrich_without_website_or_phone() -> None:
    lead = enrich(make_place(types=()))
    assert lead.website is None
    assert lead.presence.label is Presence.NONE
    assert not lead.phone.valid
    assert lead.category == OTHER


def test_enrich_keeps_an_unreadable_listed_website_out_of_none() -> None:
    lead = enrich(make_place(website="https://www.google.com/url?sa=U"))
    assert lead.website is None
    assert lead.presence.label is Presence.HAS_SITE


def test_enrich_reads_an_internationalised_domain() -> None:
    lead = enrich(make_place(website="https://boulangerie-généreuse.ca/"))
    assert lead.website == "https://xn--boulangerie-gnreuse-nzbb.ca"
    assert lead.presence.label is Presence.HAS_SITE


def test_off_niche_category_is_scored_down_with_a_reason() -> None:
    electrician = make_place(
        review_count=50, rating=4.6, phone="514-555-0123", types=("Electrician",)
    )
    on_niche = enrich(electrician, niche_category="electrician")
    off_niche = enrich(electrician, niche_category="plumber")
    assert off_niche.score.score < on_niche.score.score
    assert any("not plumber" in reason for reason in off_niche.score.reasons)
    assert not any("not " in reason for reason in on_niche.score.reasons)


def test_unknown_niche_category_does_not_penalise() -> None:
    place = make_place(review_count=10, types=("Electrician",))
    assert enrich(place, niche_category=OTHER).score == enrich(place).score


def test_an_osm_place_is_not_said_to_lack_google_reviews() -> None:
    place = make_place(phone="514-555-0123").model_copy(update={"source": "osm"})
    lead = enrich(place)
    assert lead.presence.signals == ("No website is tagged in OpenStreetMap.",)
    assert "OpenStreetMap has no reviews, so demand is unknown." in lead.score.reasons
    assert not any("Google" in reason for reason in lead.score.reasons)
