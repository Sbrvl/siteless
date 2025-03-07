"""Draft a pitch: the template by default (free), the LLM when configured, the template again
whenever the LLM cannot give a checked draft (decisions D23, D24)."""

import structlog
from agents import Model
from agents.exceptions import AgentsException
from openai import OpenAIError

from siteless.pitch.agent import UnsupportedDraftError, draft_with_model
from siteless.pitch.facts import SUPPORTED_LANGUAGES, Channel, Pitch, PitchFacts
from siteless.pitch.templates import template_pitch
from siteless.planner import TokenUsage, build_model
from siteless.settings import Settings

FALLBACK_LANGUAGE = "en"

log = structlog.get_logger(__name__)


def resolve_language(requested: str | None, plan_language: str | None) -> tuple[str, list[str]]:
    """The language to write in, and a note when it is not the one asked for or expected.

    The default is the first language of the plan of the latest run that found the place
    (decision D17), else English.
    """
    wanted = requested or plan_language or FALLBACK_LANGUAGE
    if wanted in SUPPORTED_LANGUAGES:
        return wanted, []
    supported = ", ".join(SUPPORTED_LANGUAGES)
    return FALLBACK_LANGUAGE, [
        f"Pitches are not available in {wanted!r} yet ({supported}); this one is in English."
    ]


async def draft_pitch(
    facts: PitchFacts,
    channel: Channel,
    language: str,
    *,
    settings: Settings,
    model: Model | None = None,
) -> Pitch:
    """A pitch in a supported language; `model` replaces the configured LLM in tests and evals."""
    if not settings.pitch_uses_llm and model is None:
        return _template(facts, channel, language, [])
    try:
        return await draft_with_model(
            facts, channel, language, model=model or build_model(settings)
        )
    except UnsupportedDraftError as exc:
        log.info("pitch.draft_rejected", problems=exc.found)
        note = (
            "The model's drafts stated things the facts do not back "
            f"({'; '.join(exc.found)}), so this is the template."
        )
        return _template(facts, channel, language, [note], exc.usage)
    except (AgentsException, OpenAIError) as exc:
        log.warning("pitch.model_failed", error=str(exc))
        note = (
            f"The model failed ({exc}), so this is the template. Check LLM_BASE_URL, LLM_MODEL "
            "and LLM_API_KEY, or set PITCH_DRAFTER=template."
        )
        return _template(facts, channel, language, [note])


def _template(
    facts: PitchFacts,
    channel: Channel,
    language: str,
    notes: list[str],
    usage: TokenUsage | None = None,
) -> Pitch:
    text = template_pitch(facts, channel, language)
    return Pitch(
        **text.model_dump(),
        channel=channel,
        language=language,
        drafter="template",
        notes=notes,
        usage=usage or TokenUsage(),
    )
