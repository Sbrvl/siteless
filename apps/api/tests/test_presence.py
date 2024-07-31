import pytest

from siteless.models import Presence
from siteless.presence import classify_presence, normalise_website


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        (None, None),
        ("", None),
        ("   ", None),
        ("n/a", None),
        ("mailto:info@plomberie-exemple.ca", None),
        ("plomberie-exemple.ca", "https://plomberie-exemple.ca"),
        ("  plomberie-exemple.ca  ", "https://plomberie-exemple.ca"),
        ("//plomberie-exemple.ca", "https://plomberie-exemple.ca"),
        ("http://plomberie-exemple.ca", "http://plomberie-exemple.ca"),
        ("HTTPS://WWW.Plomberie-Exemple.CA/", "https://www.plomberie-exemple.ca"),
        ("https://plomberie-exemple.ca/Services/", "https://plomberie-exemple.ca/Services"),
        ("https://plomberie-exemple.ca/#contact", "https://plomberie-exemple.ca"),
        (
            "https://plomberie-exemple.ca/?utm_source=gmb&utm_medium=organic&lang=fr&fbclid=x1",
            "https://plomberie-exemple.ca?lang=fr",
        ),
        (
            "https://www.google.com/url?q=https://plomberie-exemple.ca/&sa=U&ved=abc",
            "https://plomberie-exemple.ca",
        ),
        (
            "/url?q=https%3A%2F%2Fwww.facebook.com%2Fplomberieexemple&sa=U",
            "https://www.facebook.com/plomberieexemple",
        ),
        (
            "https://www.google.ca/url?url=http://boulangerie-fictive.ca&rct=j",
            "http://boulangerie-fictive.ca",
        ),
        (
            "https://l.facebook.com/l.php?u=https%3A%2F%2Fboulangerie-fictive.ca%2F%3Ffbclid%3Dz",
            "https://boulangerie-fictive.ca",
        ),
        ("https://www.google.com/url?sa=U", None),
        (
            "plomberie-exemple.ca/?ref=https://x.com",
            "https://plomberie-exemple.ca?ref=https%3A%2F%2Fx.com",
        ),
        (
            "www.salon-fictif.ca/a?next=http://b.c",
            "https://www.salon-fictif.ca/a?next=http%3A%2F%2Fb.c",
        ),
        ("https://boulangerie-généreuse.ca", "https://xn--boulangerie-gnreuse-nzbb.ca"),
        ("https://plomberie-exemple.ca./", "https://plomberie-exemple.ca"),
        (
            "https://www.google.com/url/?q=https%3A%2F%2Fplomberie-exemple.ca",
            "https://plomberie-exemple.ca",
        ),
        (
            "https://l.facebook.com/l.php/?u=https%3A%2F%2Fplomberie-exemple.ca",
            "https://plomberie-exemple.ca",
        ),
    ],
)
def test_normalise_website(raw: str | None, expected: str | None) -> None:
    assert normalise_website(raw) == expected


def test_normalise_website_is_idempotent() -> None:
    once = normalise_website("WWW.Salon-Fictif.ca/?utm_campaign=x")
    assert once is not None
    assert normalise_website(once) == once


@pytest.mark.parametrize(
    "website",
    [
        "https://www.facebook.com/plomberieexemple",
        "https://m.facebook.com/plomberieexemple",
        "fb.com/plomberieexemple",
        "https://www.instagram.com/salonfictif/",
        "https://linktr.ee/salonfictif",
        "https://www.tiktok.com/@salonfictif",
        "https://x.com/salonfictif",
        "https://twitter.com/salonfictif",
        "https://www.linkedin.com/company/salon-fictif",
        "https://www.youtube.com/@salonfictif",
        "https://www.yelp.ca/biz/salon-fictif-montreal",
        "https://fr.yelp.ca/biz/salon-fictif-montreal",
        "https://www.yelp.com/biz/salon-fictif",
        "https://www.pagesjaunes.ca/bus/Quebec/Montreal/Salon-Fictif/123",
        "https://www.yellowpages.ca/bus/Ontario/Ottawa/Salon-Fictif/123",
        "https://www.tripadvisor.ca/Restaurant_Review-fictif",
        "https://homestars.com/companies/123-plomberie-exemple",
        "https://plomberie-exemple.business.site/",
        "https://sites.google.com/view/plomberie-exemple",
        "https://g.page/plomberie-exemple",
        "https://maps.app.goo.gl/AbCdEf",
        "https://www.google.ca/maps/place/plomberie-exemple",
        "https://salonfictif.wixsite.com/salon",
        "https://salon-fictif.square.site",
        "https://salonfictif.godaddysites.com",
        "https://www.fresha.com/a/salon-fictif-montreal",
        "https://booksy.com/en-ca/123_salon-fictif",
        "https://www.vagaro.com/salonfictif",
        "https://clinique-fictive.janeapp.com",
        "https://www.gorendezvous.com/clinique-fictive",
        "https://squareup.com/appointments/book/abc",
        "https://www.opentable.ca/r/bistro-fictif",
        "https://www.ubereats.com/ca/store/bistro-fictif/abc",
        "https://www.doordash.com/store/bistro-fictif-123",
        "https://www.skipthedishes.com/bistro-fictif",
        "https://calendly.com/salon-fictif",
        "https://WWW.FACEBOOK.COM/PlomberieExemple/",
        "https://www.google.com/url?q=https://www.facebook.com/plomberieexemple",
        "https://maps.google.ca/maps?cid=123",
        "https://maps.google.com/?cid=123",
        "https://goo.gl/maps/AbCdEf",
        "https://share.google/AbCdEf",
        "https://business.google.com/website/plomberie-exemple",
        "https://wa.me/15145550123",
        "https://api.whatsapp.com/send?phone=15145550123",
        "https://www.threads.net/@salonfictif",
        "https://www.google.com/url/?q=https%3A%2F%2Fwww.facebook.com%2Fplomberieexemple",
    ],
)
def test_social_booking_directory_and_free_builder_hosts_are_social_only(website: str) -> None:
    verdict = classify_presence(website)
    assert verdict.label is Presence.SOCIAL_ONLY
    assert verdict.signals


@pytest.mark.parametrize(
    ("website", "named"),
    [
        ("https://line.me/R/ti/p/@salon-fictif", "LINE"),
        ("https://lin.ee/AbCdEf", "LINE"),
        ("https://vk.com/salon_fictif", "VK"),
        ("https://t.me/salonfictif", "Telegram"),
        ("https://blog.naver.com/salonfictif", "Naver or Kakao"),
        ("https://pf.kakao.com/_abcdef", "Naver or Kakao"),
        ("https://www.yelp.co.uk/biz/salon-fictif-manchester", "Yelp"),
        ("https://www.yelp.de/biz/klempner-muster-berlin", "Yelp"),
        ("https://www.yelp.com.au/biz/cafe-fictif-melbourne", "Yelp"),
        ("https://www.yell.com/biz/salon-fictif-manchester-123/", "Yellow Pages"),
        ("https://www.pagesjaunes.fr/pros/12345678", "Yellow Pages"),
        ("https://www.gelbeseiten.de/gsbiz/abc-123", "Yellow Pages"),
        ("https://www.paginasamarillas.es/f/madrid/salon-fictif_123.html", "Yellow Pages"),
        ("https://www.yellowpages.com.au/sa/salon-fictif-123", "Yellow Pages"),
        ("https://www.seccionamarilla.com.mx/informacion/salon-fictif", "Yellow Pages"),
        ("https://www.justdial.com/Mumbai/Salon-Fictif/022P123", "directory"),
        ("https://www.checkatrade.com/trades/plumbermuster", "directory"),
        ("https://www.tripadvisor.co.uk/Restaurant_Review-fictif", "Tripadvisor"),
        ("https://www.doctolib.de/zahnarzt/berlin/dr-muster", "booking"),
        ("https://www.treatwell.co.uk/place/salon-fictif/", "booking"),
        ("https://beauty.hotpepper.jp/slnH000000000/", "booking"),
        ("https://deliveroo.co.uk/menu/manchester/cafe-fictif", "delivery"),
        ("https://www.ifood.com.br/delivery/sao-paulo-sp/padaria-ficticia/abc", "delivery"),
        ("https://www.rappi.com.mx/restaurantes/123-panaderia-ficticia", "delivery"),
        ("https://www.lieferando.at/speisekarte/pizzeria-fiktiv", "delivery"),
        ("https://www.lieferando.de/speisekarte/pizzeria-fiktiv", "delivery"),
        ("https://www.justeat.it/restaurants-pizzeria-fittizia", "delivery"),
        ("https://www.just-eat.co.uk/restaurants-cafe-fictif", "delivery"),
        ("https://www.thuisbezorgd.nl/menu/pizzeria-fictief", "delivery"),
        ("https://www.pedidosya.com.ar/restaurantes/panaderia-ficticia", "delivery"),
        ("https://www.google.co.uk/maps/place/salon-fictif", "Google"),
        ("https://salon-fictif.negocio.site/", "Google Business Profile"),
        ("https://taplink.cc/salonfictif", "link-in-bio"),
        ("https://wa.link/abc123", "WhatsApp"),
        ("https://www.pinterest.co.uk/salonfictif/", "Pinterest"),
    ],
)
def test_worldwide_social_directory_and_booking_hosts_are_social_only(
    website: str, named: str
) -> None:
    verdict = classify_presence(website)
    assert verdict.label is Presence.SOCIAL_ONLY
    assert any(named in signal for signal in verdict.signals)


@pytest.mark.parametrize(
    "website",
    [
        "https://plomberie-exemple.ca",
        "https://www.salon-fictif.com/rendez-vous",
        "https://notyelp.de",
        "https://yelpfans.co.uk",
        "https://yelp.salon-fictif.de",
        "https://yelp.foo.com",
        "https://houzz.abc.de",
        "https://www.tripadvisor.abc.de",
        "https://google.foo.com",
        "https://maps.google.abc.de",
        "https://www.naver-salon-fictif.jp",
        "https://klempner-muster.example",
        "https://evil-facebook.com",
        "https://facebook.com.plomberie-exemple.ca",
        "https://notyelp.ca",
        "https://mybusiness.site.example.ca",
        "https://google.com.salon-fictif.ca",
        "https://salonfictif.ca/facebook.com",
    ],
)
def test_owned_and_lookalike_domains_are_has_site(website: str) -> None:
    verdict = classify_presence(website)
    assert verdict.label is Presence.HAS_SITE
    assert verdict.signals


@pytest.mark.parametrize("website", [None, "", "   ", "n/a", "N/A", "none", "-"])
def test_missing_website_is_none(website: str | None) -> None:
    verdict = classify_presence(website)
    assert verdict.label is Presence.NONE
    assert verdict.signals


def test_social_signal_names_the_platform() -> None:
    verdict = classify_presence("https://www.instagram.com/salonfictif")
    assert any("Instagram" in signal for signal in verdict.signals)


def test_has_site_signal_names_the_domain() -> None:
    verdict = classify_presence("https://www.salon-fictif.com/")
    assert any("salon-fictif.com" in signal for signal in verdict.signals)


@pytest.mark.parametrize(
    "website",
    [
        "https://boulangerie-généreuse.ca",
        "boulangerie-généreuse.ca/?ref=https://x.com",
        "https://plomberie-exemple.ca.",
    ],
)
def test_internationalised_and_odd_but_valid_sites_are_has_site(website: str) -> None:
    assert classify_presence(website).label is Presence.HAS_SITE


@pytest.mark.parametrize(
    "website",
    ["https://www.google.com/url?sa=U", "mailto:info@plomberie-exemple.ca", "http://exa mple.ca"],
)
def test_listed_but_unreadable_website_is_has_site_with_its_own_signal(website: str) -> None:
    verdict = classify_presence(website)
    assert verdict.label is Presence.HAS_SITE
    assert any("could not be read" in signal for signal in verdict.signals)
    assert not any("No website" in signal for signal in verdict.signals)
