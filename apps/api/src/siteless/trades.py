"""The bundled trade dictionary (trades.yaml): search terms per trade and language, free (D24)."""

import re
from dataclasses import dataclass
from functools import cache
from importlib.resources import files
from typing import Annotated

import yaml
from pydantic import BaseModel, ConfigDict, Field, StringConstraints, TypeAdapter

from siteless.planner import term_key

LANGUAGES = (
    *("en", "fr", "de", "es", "pt", "it", "nl", "pl"),
    *("sv", "da", "no", "fi", "ja", "tr", "ar", "ca"),
)
# GeoNames writes Norwegian as no, nb (Bokmål) or nn (Nynorsk); the dictionary has Bokmål as no.
LANGUAGE_ALIASES = {"nb": "no", "nn": "no"}
# A typed niche containing a known term of at least this length is that trade, more narrowly
# ("emergency plumber" is a plumber); shorter ones ("bar", "spa") would match too much.
MIN_CONTAINED_LENGTH = 5

TermText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]


class Trade(BaseModel):
    model_config = ConfigDict(frozen=True, extra="forbid")

    name: str = Field(description="Everyday English name, used as the plan's niche_en")
    category: str
    terms: dict[str, tuple[TermText, ...]]


@dataclass(frozen=True, slots=True)
class TradeMatch:
    trade: Trade
    # False when the niche only contains one of the trade's terms ("emergency plumber").
    exact: bool


class _Entry(BaseModel):
    model_config = ConfigDict(extra="allow")

    category: str


def dictionary_language(code: str) -> str:
    return LANGUAGE_ALIASES.get(code, code)


@cache
def trades() -> tuple[Trade, ...]:
    raw = yaml.safe_load(files("siteless").joinpath("trades.yaml").read_text(encoding="utf-8"))
    entries = TypeAdapter(dict[str, _Entry]).validate_python(raw)
    return tuple(_trade(name, entry) for name, entry in entries.items())


def _trade(name: str, entry: _Entry) -> Trade:
    terms = TypeAdapter(dict[str, tuple[TermText, ...]]).validate_python(entry.model_extra or {})
    if set(terms) != set(LANGUAGES) or not all(1 <= len(t) <= 3 for t in terms.values()):
        msg = f"trades.yaml: {name!r} needs 1 to 3 terms in each of {', '.join(LANGUAGES)}"
        raise ValueError(msg)
    return Trade(name=name, category=entry.category, terms=terms)


@cache
def _index() -> dict[str, Trade]:
    """Every term and trade name, compared with term_key, to its trade; refuses collisions."""
    index: dict[str, Trade] = {}
    for trade in trades():
        for text in (trade.name, *(t for terms in trade.terms.values() for t in terms)):
            key = term_key(text)
            if index.setdefault(key, trade) is not trade:
                msg = f"trades.yaml: {text!r} is in both {index[key].name!r} and {trade.name!r}"
                raise ValueError(msg)
    return index


def find_trade(niche: str) -> TradeMatch | None:
    """The trade a typed niche names, in any of the dictionary's languages, or None."""
    key = term_key(niche)
    index = _index()
    for candidate in (key, key.removesuffix("s"), key.removesuffix("es")):
        if candidate in index:
            return TradeMatch(index[candidate], exact=True)
    contained = [
        k
        for k in index
        if len(k) >= MIN_CONTAINED_LENGTH and re.search(rf"(?<!\w){re.escape(k)}(?!\w)", key)
    ]
    if not contained:
        return None
    return TradeMatch(index[max(contained, key=len)], exact=False)
