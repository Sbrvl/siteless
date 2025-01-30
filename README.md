# Google Maps Lead Scraper

Finds Canadian businesses on Google Maps that have **no website** — ready-to-contact leads exported as a CRM-ready CSV.

---

## Free mode: OpenStreetMap, no paid service

siteless runs without paying anyone (decision D24). With no `SERPER_API_KEY`, places come from
OpenStreetMap through the Overpass API: each search asks for the trade's OSM tags (plumber is
`craft=plumber`) around the city's centre, or the area drawn on the map, and costs nothing; runs
show their cost as "free (OpenStreetMap)". Add a Serper key for Google Maps listings, which cover
more small businesses and include reviews.

The trade-off: OpenStreetMap lists fewer businesses than Google, has no reviews, and its "no
website" means **no website tagged**, weaker evidence than a Google profile without one. Every
lead shows its source, and the presence reason says which it is.
Coverage is best for shop-front trades (restaurants, salons, cafés) and thinnest for trades
that work from a van (plumbers, electricians): a live check found 2 plumbers tagged within 3 km of
central Lisbon. See [docs/place-sources.md](docs/place-sources.md#the-trade-off).

| Variable | Default | What it does |
| --- | --- | --- |
| `PLACE_SOURCE` | `auto` | `auto` (Serper with a key, else OpenStreetMap), `osm` or `serper` |
| `OVERPASS_URL` | two public instances that allow any project | Overpass endpoints, comma-separated, tried in order; self-host for heavy use |

Details, the public instances' usage policies and self-hosting: [docs/place-sources.md](docs/place-sources.md).

## How it works

```
┌─────────────────────────────────────────────────────────────────────┐
│                          Streamlit UI                               │
│                                                                     │
│   Niche input  +  Scope selector  +  Max leads cap                 │
└──────────────────────────┬──────────────────────────────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────────────────┐
│               Keyword Expansion  (OpenAI Agents SDK)                │
│                                                                     │
│   Agent prompt: "plumber"                                           │
│                                                                     │
│   DeepSeek v4-flash returns:                                        │
│     EN → plumber, plumbing contractor, drain specialist, ...        │
│     FR → plombier, plomberie, tuyauteur, ...                        │
└──────────────────────────┬──────────────────────────────────────────┘
                           │
                           │  User reviews terms + cities,
                           │  toggles off anything irrelevant
                           ▼
┌─────────────────────────────────────────────────────────────────────┐
│                    Search Plan Builder                              │
│                                                                     │
│   term × city grid  →  e.g. "plombier Montreal, QC"                │
│                             "plumber Toronto, ON"                   │
│                             "plomberie Laval, QC"  ...             │
│                                                                     │
│   Credit check: N searches vs. Serper monthly limit (2 400)        │
└──────────────────────────┬──────────────────────────────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────────────────┐
│                    Serper Maps API                                  │
│                    google.serper.dev/maps                           │
│                                                                     │
│   POST  { q, gl: "ca", hl: "en"|"fr", num: 20 }                   │
│                                                                     │
│   Returns up to 20 Google Maps results per query:                  │
│   business name, address, phone, rating, reviews, website?         │
└──────────────────────────┬──────────────────────────────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────────────────┐
│                    Filter + Deduplicate                             │
│                                                                     │
│   Keep only  →  website field absent or empty                      │
│   Deduplicate →  by  "Business name | Location"                    │
│   Cap  →  stop once max-leads limit is reached (saves credits)     │
└──────────────────────────┬──────────────────────────────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────────────────┐
│                      CSV Export                                     │
│                                                                     │
│   Business name  │ Location  │ Niche  │ Contact name  │ Website    │
│   Email  │ Phone  │ Proposed service  │ Status  │ Date of outreach  │
│   Date of reconnection  │ Associated files and notes               │
│                                                                     │
│   Pre-filled: Business name, Location, Niche, Phone                │
│   Empty (fill manually): everything else                           │
└─────────────────────────────────────────────────────────────────────┘
```

---

## Technologies

| Layer | Tool | Why |
|---|---|---|
| UI | [Streamlit](https://streamlit.io) | Instant browser UI, no frontend code needed |
| AI agent | [OpenAI Agents SDK](https://github.com/openai/openai-agents-python) | Structured agent runtime with custom provider support |
| LLM | [DeepSeek v4-flash](https://platform.deepseek.com) | Fast and cheap for a simple keyword expansion task |
| Search | [Serper Maps API](https://serper.dev) | Google Maps results via API (2 400 searches/month on free tier) |
| Language | Python 3.11 | — |
| Package manager | [uv](https://github.com/astral-sh/uv) | Fast, no system Python conflicts |

---

## Pipeline in plain English

1. **You type a niche** — e.g. `hair salon`
2. **DeepSeek expands it** into 4–7 English terms and 4–7 Quebec French terms (synonyms, colloquial names, industry variations)
3. **You review** the terms and cities on screen — uncheck anything that doesn't fit before a single credit is spent
4. **The scraper fires** one Serper Maps search per `term × city` combination, cycling through your selected Canadian cities
5. **Each result is checked** — if the business has no website field, it's kept; if it has one, it's discarded
6. **Duplicates are removed** — same business showing up across multiple search terms is counted once
7. **You hit Download CSV** — a 12-column CRM-ready file drops, pre-filled with what Serper knows and blank columns ready for your outreach notes

---

## City scopes

| Scope | Cities covered |
|---|---|
| Montreal area | Montreal, Laval, Longueuil, Brossard, LaSalle, Verdun, Saint-Laurent |
| Quebec province | All of the above + Quebec City, Gatineau, Sherbrooke, Trois-Rivières, Saguenay, Lévis |
| All of Canada | Quebec province + Toronto, Ottawa, Mississauga, Brampton, Hamilton, London, Vancouver, Victoria, Calgary, Edmonton, Winnipeg, Halifax, Saskatoon, Regina |

---

## Project structure

```
.
├── app.py               # Streamlit UI — main entry point
├── keyword_expander.py  # OpenAI Agents SDK + DeepSeek keyword agent
├── serper_client.py     # Serper Maps API calls
├── config.py            # Env vars + city lists
├── usage_tracker.py     # Persists Serper credit usage across sessions
├── exporter.py          # CSV writer (CLI fallback)
├── main.py              # CLI fallback (no UI)
├── requirements.txt
├── .env                 # API keys — never committed
└── .serper_usage.json   # Auto-generated credit counter — never committed
```

---

## Free mode: planning without an LLM

The siteless API (`apps/api`) plans searches without any paid service when no `LLM_API_KEY` is
set: places come from the bundled GeoNames gazetteer and search terms from a built-in dictionary
of 92 trades in 16 languages. Load the gazetteer once with `siteless gazetteer load`; `docker
compose up` does it on first start. How it works: [docs/planning.md](docs/planning.md).

| Variable | Default | What it does |
| --- | --- | --- |
| `PLANNER` | `auto` | `auto` plans with the LLM when `LLM_API_KEY` is set, otherwise for free; `llm` always uses the LLM (and needs the key); `deterministic` always plans for free |
| `LLM_API_KEY` | empty | Optional. Any OpenAI-compatible provider; reads postal codes and writes more tailored terms |
| `LLM_BASE_URL`, `LLM_MODEL` | OpenAI, `gpt-5-mini` | The LLM's endpoint and model |
| `DEMO_MODE` | `false` | `true` replays recorded sample plans and listings instead of searching |

With no keys at all, a fresh install plans with the gazetteer and searches OpenStreetMap: real
leads, nothing paid.

Place data from [GeoNames](https://www.geonames.org/), licensed under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

## Setup

```bash
# 1. Install uv (one-time)
curl -LsSf https://astral.sh/uv/install.sh | sh

# 2. Create virtual environment and install dependencies
uv venv
source .venv/bin/activate
uv pip install -r requirements.txt

# 3. Add your API keys to .env
SERPER_API_KEY=...
DEEPSEEK_API_KEY=...

# 4. Run
streamlit run app.py
```
