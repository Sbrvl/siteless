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

# Claims a draft cannot back with the facts: awards, superlatives, history, owners, credentials.
_CLAIMS: dict[str, str] = {
    "en": r"award|\bbest\b(?!\s+(?:regards|wishes))|\bnumber one\b|\bleading\b|top[- ]rated"
    r"|\bthe most\b|\bmost popular\b|\bfamily[- ](?:owned|run)\b|\bsince\b|\byears of\b"
    r"|\bowners?\b|\bfounded\b|\bestablished\b|\bcheapest\b|\bfamous\b|\brenowned\b"
    r"|\bcertified\b|\blicensed\b|\btrusted by\b|\bfavou?rite\b",
    "fr": r"\bprix\b|\bprimée?s?\b|récompens|\bmeilleure?s?\b|\bnuméro un\b|\bleader\b"
    r"|\b(?:le|la|les) plus\b|\bdepuis\b|\bans d'expérience|\bpropriétaire|\bfondée?s?\b"
    r"|\bfamilial|\bcertifiée?s?\b|\bcélèbres?\b|\bréputée?s?\b|\bpréférée?s?\b",
    "de": r"auszeichnung|ausgezeichnet|preisgekrönt|\bbeste[nrs]?\b(?!\s+grü)|\bam besten\b"
    r"|\bnummer eins\b|marktführer|\bseit\b|\bjahre(?:n)? erfahrung|\binhaber"
    r"|\bgegründet|familienbetrieb|\bzertifiziert|\bberühmt|\bbeliebteste",
    "es": r"\bpremi(?:o|os|ado|ada)\b|\bmejor(?:es)?\b|\bnúmero uno\b|\blíder\b"
    r"|\b(?:el|la|los|las) más\b|\bdesde\b|\baños de experiencia|\bdueñ[oa]s?\b"
    r"|\bpropietari|\bfundad[oa]s?\b|\bfamiliar\b|\bcertificad|\bfamos[oa]s?\b",
    "pt": r"\bpr[éê]mios?\b|\bpremiad|\bmelhor(?:es)?\b|\bnúmero um\b|\blíder\b"
    r"|\b(?:o|a|os|as) mais\b|\bdesde\b|\banos de experiência|\bdon[oa]s?\b"
    r"|\bproprietári|\bfundad[oa]s?\b|\bfamiliar\b|\bcertificad|\bfamos[oa]s?\b",
    "it": r"\bpremi(?:o|ata|ato|ati|ate)?\b|\bmiglior|\bnumero uno\b|\bleader\b"
    r"|\b(?:il|la|i|le|gli) più\b|\bda (?:oltre )?anni\b|\banni di esperienza|\btitolar"
    r"|\bproprietari|\bfondat|conduzione familiare|\bcertificat|\bfamos",
    "nl": r"prijswinnend|onderscheiding|\b(?:de|het) beste?\b|\bnummer (?:één|een)\b"
    r"|marktleider|\bmeest\b|\bsinds\b|\bjaar ervaring|\beigenaar|\bopgericht"
    r"|familiebedrijf|\bgecertificeerd|\bberoemd",
}
_TITLES: dict[str, str] = {
    "en": r"\b(?:mr|mrs|ms|miss|dr|sir|madam)\b\.?",
    "fr": r"\b(?:monsieur|madame|mademoiselle|mme|mlle)\b|\bM\.\s",
    "de": r"\b(?:herr|frau|hr\.|fr\.|dr\.)",
    "es": r"\b(?:señor|señora|señorita|sr\.|sra\.|srta\.|don|doña)\b",
    "pt": r"\b(?:senhor|senhora|sr\.|sra\.|dona|dr\.|dra\.)",
    "it": r"\b(?:signor|signora|signorina|sig\.|sig\.ra|dott\.)",
    "nl": r"\b(?:meneer|mevrouw|dhr\.|mevr\.|de heer)",
}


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
    found = [f'states a number not in the facts: "{n}"' for n in _stray_numbers(text, facts)]
    if money := _MONEY.search(text):
        found.append(f'mentions money or a ranking: "{money[0]}"')
    for rule, what in ((_CLAIMS, "makes a claim"), (_TITLES, "addresses a person")):
        if match := re.search(rule[language], text, re.IGNORECASE):
            found.append(f'{what} the facts do not back: "{match[0].strip()}"')
    if facts.source == "osm" and "google maps" in text.lower():
        found.append("says the place is on Google Maps; it was found on OpenStreetMap")
    found += [f'names a platform not in the facts: "{p}"' for p in _other_platforms(text, facts)]
    if language not in _NO_PROPER_NOUN_CHECK:
        found += [f'names "{word}", which is not in the facts' for word in _strangers(text, facts)]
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
    return [
        f"does not name the {what} ({value})"
        for what, value in (("business", facts.name), ("city", facts.city))
        if value.casefold() not in said
    ]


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


def _strangers(text: str, facts: PitchFacts) -> list[str]:
    """Capitalised words inside a sentence that no fact contains: likely invented names."""
    facts_text = " ".join([*_fact_strings(facts), facts.platform or ""])
    allowed = _ALLOWED_WORDS | {part.casefold() for part in _NAME_PART.findall(facts_text)}
    found = []
    for match in _NAME_PART.finditer(text):
        word = match[0]
        if not word[0].isupper() or word.casefold() in allowed:
            continue
        before = text[: match.start()].rstrip(_OPENERS)
        if before and before[-1] not in _SENTENCE_ENDS:
            found.append(word)
    return list(dict.fromkeys(found))
