"""The deterministic pitch checker: a draft may state only the place's facts (decision D23).

It runs on every LLM draft before the checker agent, and in CI on every template. It cannot
understand meaning, so it errs strict: a number, a currency, a title, a superlative or a proper
noun that the facts do not contain is a problem. The LLM path then retries or falls back to the
template, which is always clean.
"""

import re

from siteless.pitch.facts import Channel, PitchFacts, PitchText
from siteless.pitch.templates import format_count, format_rating, search_term
from siteless.pitch.wording import WORDINGS

MAX_EMAIL_WORDS = 150
MAX_SUBJECT_WORDS = 12
MAX_OPENER_WORDS = 60
MAX_POINT_WORDS = 30
TALKING_POINTS = 3

_WORD = re.compile(r"[^\W_]+(?:['\u2019][^\W_]+)*")
_DIGITS = re.compile(r"\d+")
# Names are compared word by word, split at apostrophes, hyphens and "&" alike on both sides.
_LEADING_ARTICLE = re.compile(r"^(?:Les |Le |La |L['\u2019]|Il |Lo )")
_NAME_PART = re.compile(r"[^\W_]+")
_PLACEHOLDER = re.compile(r"[\[\]{}<>]|\b(?:TODO|TBD|XXX|lorem ipsum)\b", re.IGNORECASE)
_MONEY = re.compile(
    r"[$€£¥₹%]|\b(?:usd|eur|gbp|cad|aud|chf|dollars?|euros?|pounds?|reais|pesos?)\b|#\s?1\b",
    re.IGNORECASE,
)
# Openers that do not end a sentence's first word: quotes, brackets, inverted marks.
_OPENERS = "\u00ab\u201c\u201e\u2018\"'(\u00bf\u00a1 \t"
_SENTENCE_ENDS = ".!?:;\n"
_PLATFORM_NAMES = ("Facebook", "Instagram", "TikTok", "LinkedIn", "YouTube", "Twitter")
# Capitalised mid-sentence without being a claim about the business.
_ALLOWED_WORDS = frozenset(
    {"google", "maps", "openstreetmap", "i", "e-mail", "monday", "tuesday", "wednesday"}
    | {"thursday", "friday", "saturday", "sunday"}
)
# German capitalises every noun, so a capital says nothing there; its titles are still caught.
_NO_PROPER_NOUN_CHECK = frozenset({"de"})

# Claims about the business a draft cannot back with its facts: awards, superlatives, history,
# credentials. Ordinary words that only look like claims ("since you have no site", "business
# owners", "the best time to call", "am besten", "desde el móvil") are left alone: names, years
# and prices are caught by the name, number and money checks instead.
_CLAIMS: dict[str, str] = {
    "en": r"\baward|\bbest\b(?!\s+(?:regards|wishes|time|way|day))|\bnumber one\b|\bleading\b"
    r"|top[- ]rated|\bmost (?:popular|trusted|reliable|experienced|loved)\b"
    r"|\bfamily[- ](?:owned|run)\b|\bfor (?:many )?(?:years|decades|generations)\b"
    r"|\byears of experience\b|\bfounded\b|\bestablished\b|\bcheapest\b|\bfamous\b"
    r"|\brenowned\b|\bcertified\b|\blicensed\b|\btrusted by\b|\bfavou?rite\b",
    "fr": r"\bprimée?s?\b|récompens"
    r"|\b(?:le|la|les) meilleure?s?\b(?!\s+(?:moment|façon|moyen|manière))"
    r"|\bnuméro un\b|\bleader\b|\b(?:le|la|les) plus (?:réputée?|connue?|populaire|apprécié)"
    r"|\bdepuis (?:des|de nombreuses|plus de|toujours|longtemps)\b|\bans d'expérience"
    r"|\bfondée?s?\b|\bentreprise familiale\b|\bcertifiée?s?\b|\bcélèbres?\b|\bréputée?s?\b",
    "de": r"auszeichnung|ausgezeichnet|preisgekrönt|\b(?:der|die|das|den|dem) beste[nrs]?\b"
    r"|\bnummer eins\b|marktführer|\bseit (?:vielen |über |mehr als )?(?:jahren|jahrzehnten)"
    r"|\bjahren? erfahrung|\bgegründet|familienbetrieb|\bzertifiziert|\bberühmt|\bbeliebteste",
    "es": r"\bpremiad[oa]s?\b|\bpremios?\b"
    r"|\b(?:el|la|los|las) mejor(?:es)?\b(?!\s+(?:manera|forma|momento|hora|opción))"
    r"|\bnúmero uno\b|\blíder\b|\b(?:el|la|los|las) más (?:conocid|popular|valorad|recomendad)"
    r"|\bdesde hace (?:años|décadas)|\baños de experiencia|\bfundad[oa]s?\b"
    r"|\b(?:negocio|empresa) familiar\b|\bcertificad|\bfamos[oa]s?\b",
    "pt": r"\bpr[éê]mios?\b|\bpremiad"
    r"|\b(?:o|a|os|as) melhor(?:es)?\b"
    r"(?!\s+(?:forma|maneira|altura|hora|momento|opção|cumprimentos))"
    r"|\bnúmero um\b|\blíder\b|\b(?:o|a|os|as) mais (?:conhecid|popular|recomendad)"
    r"|\bhá (?:muitos )?(?:anos|décadas)|\banos de experiência|\bfundad[oa]s?\b"
    r"|\b(?:negócio|empresa) familiar\b|\bcertificad|\bfamos[oa]s?\b",
    "it": r"\bpremiat[oaie]\b|\bpremio\b|\b(?:il|la|i|le|gli|l')\s?miglior[ei]?\b"
    r"(?!\s+(?:modo|momento|maniera))|\bnumero uno\b|\bleader\b"
    r"|\b(?:il|la|i|le|gli) più (?:conosciut|apprezzat|famos)"
    r"|\bda (?:molti |tanti |oltre )?(?:anni|decenni)\b|\banni di esperienza|\bfondat[oaie]\b"
    r"|conduzione familiare|\bcertificat|\bfamos[oaie]\b",
    "nl": r"prijswinnend|onderscheiding|\b(?:de|het) beste\b|\bnummer (?:één|een)\b|marktleider"
    r"|\bmeest (?:populaire|betrouwbare|ervaren|bekende)\b|\bal (?:jaren|decennia|generaties)\b"
    r"|\bsinds jaar en dag\b|\bjaar ervaring|\bopgericht|familiebedrijf|\bgecertificeerd|\bberoemd",
}
# A title is someone's name about to follow; the standard greetings below are not.
_TITLES: dict[str, str] = {
    "en": r"\b(?:mr|mrs|ms|dr)\b\.?",
    "fr": r"\b(?:monsieur|madame|mademoiselle|mme|mlle)\b|\bM\.\s",
    "de": r"\b(?:herr|frau|hr|fr|dr)\b\.?",
    "es": r"\b(?:señor|señora|señorita|sr|sra|srta|don|doña)\b\.?",
    "pt": r"\b(?:senhor|senhora|sr|sra|dona|dr|dra)\b\.?",
    "it": r"\b(?:signor|signora|signorina|sig|dott)\b\.?",
    "nl": r"\b(?:meneer|mevrouw|dhr|mevr)\b\.?|\bde heer\b",
}
# Each language's standard greetings to a stranger, read before the title and claim rules.
_SALUTATIONS: dict[str, str] = {
    "en": r"dear sir(?: or |/)madam|to whom it may concern",
    "fr": r"(?:madame|monsieur),\s*(?:madame|monsieur|messieurs)|mesdames,? messieurs",
    "de": r"(?:sehr geehrte|liebe) damen und herren",
    "es": r"estimad[oa]s? señor(?:es|as)|muy señores? m[íi]os?",
    "pt": r"(?:prezad|car|exm)[oa]s?\.? senhor(?:es|as)",
    "it": r"(?:gentil[ei]|egregi[oe]?|spettabile|gentilissim[oi])"
    r" (?:titolare|signori|ditta|responsabile)",
    "nl": r"geachte (?:heer|mevrouw)(?:\s*[/,]\s*(?:heer|mevrouw))?|beste lezer",
}
# Courtesy pronouns some languages capitalise mid-sentence.
_COURTESY: dict[str, frozenset[str]] = {
    "it": frozenset({"lei", "la", "le", "lo", "sua", "suo", "suoi", "sue", "gli"}),
    "es": frozenset({"usted", "ustedes", "ud", "uds", "vd", "vds"}),
    "nl": frozenset({"u", "uw"}),
}
# A pitch never carries a link, a web or e-mail address: none is a fact siteless holds, and one
# copied from a business's own listing text could point anywhere. Checked even when it is in the
# name, which the business controls.
_LINK = re.compile(
    r"\b(?:https?://|www\.)\S+|\b[\w.+-]+@[\w-]+(?:\.[\w-]+)+"
    r"|\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|net|org|info|biz|io|co|app|dev|site|online|shop"
    r"|example|ca|us|uk|ie|de|at|ch|fr|be|es|mx|ar|pt|br|it|nl|eu)\b",
    re.IGNORECASE,
)
# The sender never asks a stranger for money in a first message.
_PAYMENT: dict[str, str] = {
    "en": r"\bpay(?:ment|ing)?\b|\bdeposit\b|\bwire\b|\binvoice\b|bank transfer|credit card",
    "fr": r"\bpa(?:yer|iement)\b|\bacompte\b|\bvirement\b|\bfacture\b|carte bancaire",
    "de": r"\bzahl(?:en|ung)\b|anzahlung|überweis|\brechnung\b|kreditkarte",
    "es": r"\bpag(?:ar|o)\b|\bdepósito\b|transferencia|\bfactura\b|\btarjeta\b",
    "pt": r"\bpaga(?:r|mento)\b|\bdepósito\b|transferência|\bfatura\b|\bcartão\b",
    "it": r"\bpaga(?:re|mento)\b|\bacconto\b|\bbonifico\b|\bfattura\b|carta di credito",
    "nl": r"\bbetal(?:en|ing)\b|aanbetaling|overboeking|\bovermaken\b|\bfactuur\b|creditcard",
}
# "A 10-minute call" states the sender's time, not a fact about the business.
_DURATION = re.compile(
    r"\b\d+\s*-?\s*(?:minutes?|mins?|minuten|minutos|minuti|minuut)\b", re.IGNORECASE
)


def problems(text: PitchText, facts: PitchFacts, channel: Channel, language: str) -> list[str]:
    """Every reason the draft cannot be used; empty when it can."""
    rules = language if language in WORDINGS else "en"
    found = [
        *shape_problems(text, channel),
        *placeholder_problems(text),
        *missing_facts(text, facts),
    ]
    found += unsupported_claims(_all_text(text), facts, rules)
    return list(dict.fromkeys(found))


def unsupported_claims(text: str, facts: PitchFacts, language: str) -> list[str]:
    """Statements the facts do not back: numbers, money, claims, titles, names, platforms."""
    text = re.sub(_SALUTATIONS[language], " ", text, flags=re.IGNORECASE)
    numbers = _stray_numbers(_DURATION.sub(" ", text), facts)
    found = [f'states a number not in the facts: "{n}"' for n in numbers]
    if money := _MONEY.search(text):
        found.append(f'mentions money or a ranking: "{money[0]}"')
    found += [f'has a link or address siteless does not hold: "{m}"' for m in _LINK.findall(text)]
    if payment := re.search(_PAYMENT[language], text, re.IGNORECASE):
        found.append(f'asks for payment: "{payment[0]}"')
    for rule, what in ((_CLAIMS, "makes a claim"), (_TITLES, "addresses a person")):
        if match := re.search(rule[language], text, re.IGNORECASE):
            found.append(f'{what} the facts do not back: "{match[0].strip()}"')
    if facts.source == "osm" and "google maps" in text.lower():
        found.append("says the place is on Google Maps; it was found on OpenStreetMap")
    found += [f'names a platform not in the facts: "{p}"' for p in _other_platforms(text, facts)]
    if language not in _NO_PROPER_NOUN_CHECK:
        strangers = _strangers(text, facts, _COURTESY.get(language, frozenset()))
        found += [f'names "{word}", which is not in the facts' for word in strangers]
    return found


def word_count(text: str) -> int:
    return len(_WORD.findall(text))


def _all_text(text: PitchText) -> str:
    return "\n".join([text.subject, text.body, *text.talking_points])


def shape_problems(text: PitchText, channel: Channel) -> list[str]:
    found = []
    if channel == "email":
        if not text.subject.strip():
            found.append("the email has no subject")
        if word_count(text.subject) > MAX_SUBJECT_WORDS:
            found.append(f"the subject is longer than {MAX_SUBJECT_WORDS} words")
        if word_count(text.body) > MAX_EMAIL_WORDS:
            found.append(f"the email is {word_count(text.body)} words, over {MAX_EMAIL_WORDS}")
        if text.talking_points:
            found.append("an email has no talking points")
        return found
    if word_count(text.body) > MAX_OPENER_WORDS:
        found.append(f"the opener is {word_count(text.body)} words, over {MAX_OPENER_WORDS}")
    if len(text.talking_points) != TALKING_POINTS:
        found.append(f"a call needs {TALKING_POINTS} talking points")
    if any(word_count(point) > MAX_POINT_WORDS for point in text.talking_points):
        found.append(f"a talking point is longer than {MAX_POINT_WORDS} words")
    return found


def placeholder_problems(text: PitchText) -> list[str]:
    match = _PLACEHOLDER.search(_all_text(text))
    return [f'has a placeholder to fill in: "{match[0]}"'] if match else []


def missing_facts(text: PitchText, facts: PitchFacts) -> list[str]:
    said = _all_text(text).casefold()
    # "au Havre" names Le Havre: a city's leading article may be contracted away.
    city = _LEADING_ARTICLE.sub("", facts.city)
    found = [] if facts.name.casefold() in said else [f"does not name the business ({facts.name})"]
    if city.casefold() not in said:
        found.append(f"does not name the city ({facts.city})")
    return found


def _stray_numbers(text: str, facts: PitchFacts) -> list[str]:
    allowed = set(_DIGITS.findall(" ".join(_fact_strings(facts))))
    return list(dict.fromkeys(n for n in _DIGITS.findall(text) if n not in allowed))


def _fact_strings(facts: PitchFacts) -> list[str]:
    """The facts as any supported language may write them."""
    strings = [facts.name, facts.city, str(facts.review_count) if facts.review_count else ""]
    for code, wording in WORDINGS.items():
        strings.append(search_term(facts, code) or "")
        if facts.rating is not None:
            strings.append(format_rating(facts.rating, wording))
        if facts.review_count:
            strings.append(format_count(facts.review_count, wording))
    return strings


def _other_platforms(text: str, facts: PitchFacts) -> list[str]:
    return [
        name
        for name in _PLATFORM_NAMES
        if name.casefold() != (facts.platform or "").casefold()
        and re.search(rf"\b{name}\b", text, re.IGNORECASE)
    ]


def _strangers(text: str, facts: PitchFacts, courtesy: frozenset[str]) -> list[str]:
    """Capitalised words inside a sentence that no fact contains: likely invented names."""
    facts_text = " ".join([*_fact_strings(facts), facts.platform or ""])
    allowed = (
        _ALLOWED_WORDS | courtesy | {part.casefold() for part in _NAME_PART.findall(facts_text)}
    )
    found = []
    for match in _NAME_PART.finditer(text):
        word = match[0]
        if not word[0].isupper() or word.casefold() in allowed:
            continue
        before = text[: match.start()].rstrip(_OPENERS)
        if before and before[-1] not in _SENTENCE_ENDS:
            found.append(word)
    return list(dict.fromkeys(found))
