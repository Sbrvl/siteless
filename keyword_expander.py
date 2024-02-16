import re
import json
import asyncio
from openai import AsyncOpenAI
from agents import Agent, Runner
from agents.models.openai_chatcompletions import OpenAIChatCompletionsModel
from agents.tracing import set_tracing_disabled
from config import DEEPSEEK_API_KEY, DEEPSEEK_BASE_URL, DEEPSEEK_MODEL

set_tracing_disabled(True)

_client = AsyncOpenAI(
    api_key=DEEPSEEK_API_KEY,
    base_url=DEEPSEEK_BASE_URL,
)

_model = OpenAIChatCompletionsModel(
    model=DEEPSEEK_MODEL,
    openai_client=_client,
)

_agent = Agent(
    name="Keyword Expander",
    model=_model,
    instructions="""You are a bilingual Canadian business search expert specializing in Quebec and Canadian markets.

Given a business niche or category, expand it into search terms for Google Maps.

Return ONLY a JSON object with this exact structure:
{
  "english_terms": ["term1", "term2", ...],
  "french_terms": ["terme1", "terme2", ...]
}

Rules:
- 4-7 English terms: include synonyms, alternative service names, industry slang
- 4-7 French terms: Quebec French translations and synonyms (not just Google Translate — use terms Quebecers actually use)
- Short phrases only (1-4 words), no city names
- Include both formal and informal/colloquial terms
- No explanations, no markdown, just the JSON object""",
)


async def expand_keywords(niche: str) -> dict[str, list[str]]:
    result = await Runner.run(_agent, input=niche)
    text = result.final_output or ""

    match = re.search(r'\{.*\}', text, re.DOTALL)
    if match:
        try:
            data = json.loads(match.group())
            return {
                "english_terms": data.get("english_terms", [niche]),
                "french_terms": data.get("french_terms", []),
            }
        except json.JSONDecodeError:
            pass

    return {"english_terms": [niche], "french_terms": []}


def get_keywords(niche: str) -> dict[str, list[str]]:
    return asyncio.run(expand_keywords(niche))
