"""What a pitch may say about a place: only the facts siteless holds (decision D23)."""

import re
from typing import Literal

from pydantic import BaseModel, Field

from siteless.models import Country, Frozen, Language, Presence
from siteless.planner import TokenUsage

Channel = Literal["email", "call"]
Drafter = Literal["template", "llm"]
# Where the place was found; mirrors the places.source values of the OpenStreetMap source (D24).
PitchSource = Literal["serper", "osm"]
SUPPORTED_LANGUAGES: tuple[str, ...] = ("en", "fr", "de", "es", "pt", "it", "nl")

# Platforms a pitch may name, by the host the presence signal quotes (see presence.py).
_PLATFORMS: dict[str, str] = {
    "facebook.com": "Facebook",
    "fb.com": "Facebook",
    "fb.me": "Facebook",
    "instagram.com": "Instagram",
    "tiktok.com": "TikTok",
    "linkedin.com": "LinkedIn",
    "youtube.com": "YouTube",
    "youtu.be": "YouTube",
    "x.com": "X",
    "twitter.com": "X",
}
_QUOTED_HOST = re.compile(r"\(([a-z0-9.-]+\.[a-z]{2,})\)")


class PitchFacts(Frozen):
    """Everything a pitch can draw on. Anything a draft states beyond these is invented."""

    name: str = Field(min_length=1)
    category: str = Field(description="siteless category, e.g. plumber; 'other' when unknown")
    city: str = Field(min_length=1)
    country: Country
    rating: float | None = Field(default=None, ge=0, le=5)
    review_count: int = Field(default=0, ge=0)
    presence: Presence
    signals: tuple[str, ...] = Field(default=(), description="Why the presence label was given")
    source: PitchSource = "serper"

    @property
    def platform(self) -> str | None:
        """The social platform the place's only link points to, when it is a known one."""
        for signal in self.signals:
            for host in _QUOTED_HOST.findall(signal.lower()):
                bare = host.removeprefix("www.").removeprefix("m.")
                for domain, platform in _PLATFORMS.items():
                    if bare == domain or bare.endswith(f".{domain}"):
                        return platform
        return None


class PitchText(BaseModel):
    """The words of a pitch, as a drafter writes them and the checker reads them."""

    subject: str = Field(default="", description="Email subject line; empty for a call")
    body: str = Field(description="The email body, or what to say when the call is answered")
    talking_points: list[str] = Field(
        default_factory=list, description="For a call: three points to make; empty for an email"
    )


class Pitch(PitchText):
    channel: Channel
    language: Language
    drafter: Drafter = Field(description="template (free) or llm")
    notes: list[str] = Field(
        default_factory=list, description="What the user should know, e.g. a language fallback"
    )
    usage: TokenUsage = Field(default_factory=TokenUsage, description="LLM tokens spent")
