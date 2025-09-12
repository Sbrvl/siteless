# Decision log

Each decision below was argued through five separate review passes, each written from one
defined perspective (staff engineer, product designer, security reviewer, a hiring manager
skimming the repo, and a freelancer who would use the tool). They are perspectives, not
interviews with real people. Where they disagreed, the disagreement and the tie-break are
recorded. Research behind these calls is in
[research.md](research.md).

## D1. No hosted demo; a keyless demo mode instead

**Decision:** self-hosted only. `docker compose up` with no keys starts in demo mode, which
replays recorded, synthetic Serper and LLM responses and labels every screen "Demo data".

**Why:** unanimous. A hosted demo on the maintainer's keys invites credit abuse, needs auth
and spend caps, and turns the maintainer into a processor of strangers' data. A demo that
works with zero setup gives a reader the same proof in two minutes. The recordings double as
test and eval fixtures.

**Constraint from security review:** fixtures are synthetic (invented names and 555 numbers),
never real businesses.

**Amended by D25:** keys no longer decide whether siteless runs for real. With no keys at all it
plans with the free planner and searches OpenStreetMap. Demo mode is a choice
(`DEMO_MODE=true`) for trying siteless without network access; it still replays the recordings.

## D2. Job queue: Postgres, hand-rolled, no Redis

**Decision:** each run row is its own job. Workers claim with `SELECT ... FOR UPDATE SKIP
LOCKED`, hold a lease that they renew while working (a renewal only succeeds for the worker
that owns the lease), and retry up to a maximum attempt count before marking the run failed.
Workers poll once a second; `LISTEN/NOTIFY` is only added if polling proves too slow. Progress
is written to a `run_events` table; the API streams it over SSE and replays from
`Last-Event-ID` after a reconnect. A retried run does not pay twice for queries it already
made, because every Serper response is cached in Postgres before it is used.

**Why:** unanimous on Postgres. One fewer service to run and secure, runs survive restarts,
and paid work is never lost in memory. The staff engineer's caveat is adopted: if the queue
code grows past roughly 150 lines, switch to `procrastinate` rather than grow a framework.

**Rejected:** Redis (arq/RQ), because it is an extra port and service for one queue; in-process
asyncio tasks, because a crash loses a run that already spent credits.

## D3. Monorepo, one Python package

**Decision:** `apps/api` (uv, Python package `siteless`) and `apps/web` (pnpm, Next.js). The
Python package has three entry points sharing one service layer: `siteless api`,
`siteless worker`, `siteless mcp`. API and worker ship as one image with different commands.

**Why:** unanimous. One clone, one README, one compose file, one settings module where keys and
spend caps are enforced. A run started from Claude over MCP shows up live in the UI because
both go through the same service layer.

## D4. OpenAI Agents SDK, not LangGraph

**Decision:** keep the OpenAI Agents SDK already used by the original app. The planner and the
critic are two agents with Pydantic `output_type`s, wrapped behind one function,
`plan_search(niche, region) -> SearchPlan`, which the evals call directly. The provider is any
OpenAI-compatible endpoint (`LLM_BASE_URL`, `LLM_MODEL`), defaulting to OpenAI.

**Why:** planner followed by critic is a straight line, not a graph. LangGraph would be
name-dropping (hiring-manager and staff-engineer views agree). Hiding the SDK behind one
function keeps it swappable.

**Security constraint:** the plan is validated and capped (sub-niches x cities x pages) before a
single paid Serper call. That cap, not the UI, is the real spend control.

## D5. Tracing is optional; cost and progress are always in Postgres

**Decision:** every run records its Serper calls, LLM tokens and dollars in Postgres and shows
them in the UI. Langfuse is an opt-in exporter (set `LANGFUSE_*` keys). The Agents SDK's own
trace export is disabled unless the user opts in.

**Why:** the freelancer view: "needing a tracing account to start is a reason to uninstall".
The security view: traces contain business names and phone numbers, so they must not leave the
machine by default. Langfuse over LangSmith because it is open source and self-hostable, which
matches a self-hosted tool.

## D6. Web presence: three labels, each with reasons

**Decision:** classify each place as `none` (no web presence), `social_only` (the listed
"website" is Facebook, Instagram, a booking page, a directory or a free Google business.site
page) or `has_site`. Every classification stores the signals that fired, and the UI shows them.
The website field is normalised first (strip Google `/url?q=` redirects).

**Why:** research found this is the feature users judge the tool on. A wrong "no website" lead
costs the user credibility on a cold call (designer, freelancer). Competitor issue trackers show
redirect URLs breaking naive checks.

**Deferred to the roadmap:** paid verification (an extra Serper web search per lead, priced in
the estimate). The heuristics ship first; the paid check can be measured against them.

## D7. Database access: psycopg 3 and SQL, not an ORM

**Split:** the hiring-manager, designer and security views leaned to SQLAlchemy 2 + Alembic; the
staff engineer argued for psycopg 3 with SQL; the freelancer had no preference.

**Decision:** psycopg 3 (async pool) with parameterised SQL in one repository module, Pydantic
row models, and numbered plain-SQL migrations applied by a small runner.

**Why:** the work this app does in the database is Postgres-specific: `ON CONFLICT` upserts,
`pg_trgm` similarity for fuzzy dedupe, `FOR UPDATE SKIP LOCKED`. Written in SQL
these are readable and reviewable; through an ORM they are escape hatches. The hiring-manager
view's real concern was "pick one and justify it", which this entry does. The security view's
concern (parameterised SQL, allowlisted sort columns) is a review rule in either case.

**pgvector: not used.** Category normalisation is a mapping table over Google's place types, and
fuzzy dedupe is a trigram problem. Unanimous that adding embeddings here would be name-dropping.

## D8. Auth: localhost by default, one optional token

**Decision:** the API binds to 127.0.0.1. If `API_TOKEN` is set (at least 32 characters,
compared in constant time), the API requires it as a bearer token and may bind to other
addresses; without a token it refuses to bind to a non-local address. The one exception is
inside Docker Compose: the container must listen on 0.0.0.0, so compose sets
`API_PRIVATE_NETWORK=true`, which allows a tokenless bind and is only safe because compose
publishes the ports on 127.0.0.1 of the host. MCP over stdio needs
no token; MCP over HTTP uses the same token. CORS allows only the configured web origin.
Postgres is never published outside the compose network. No user accounts.

**Why:** unanimous. Accounts are a product of their own and not needed for a self-hosted tool.

## D9. Three features beyond the brief

1. **Cost estimate before every run, and a hard spend cap** enforced in the worker.
2. **"New since last run"**: re-running a search marks places not seen before. None of the
   open-source tools found in research offer it; paid tools charge for it.
3. **Lead score from 0 to 100 with plain-language reasons** (presence label, review volume and
   rating, phone validity, category fit).

**Why:** all five views picked the same three. Research found cost surprises dominate negative
reviews of commercial tools, and diffing exists only behind paywalls.

**Rejected:** CRM push (stores third-party OAuth tokens; a HubSpot-ready CSV covers it),
schedules (spend money unattended), map drawing (city chips are faster), a per-lead compliance
checklist (noise; the README and export header state the user's obligations instead).

## D10. Frontend data: React Query against the API, typed from OpenAPI

**Decision:** the browser calls the API through the web app's own origin: a Next.js rewrite
forwards `/api/*` to the FastAPI service, and when `API_TOKEN` is set, Next.js middleware adds
the bearer header on the server side. The client is generated from the API's OpenAPI schema
(`openapi-typescript`), with a CI check that the generated types are current. Live progress uses
`EventSource` against the same origin. Server components render only the page shell.

**Why:** `EventSource` cannot send an `Authorization` header, and a token kept in the browser
would be readable by any script on the page. A rewrite is not a second API: it forwards
requests unchanged and keeps SSE streaming. Hand-written route handlers that re-implement
endpoints were rejected. Protecting the web app itself when it is exposed is a deployment
concern (a reverse proxy with authentication), documented in the deploy guide.

## D11. Exports

CSV is UTF-8 with a BOM so Excel keeps accents (freelancer view). Cells are escaped against
formula injection (security view) when they start with `=`, `@`, tab or carriage return, or with
`+` or `-` followed by anything other than a phone number, so E.164 numbers like `+15145550123`
export unchanged. JSON is the API's own schema. The CRM format matches HubSpot's company import
columns. Files contain data only; the anti-spam obligations are stated in the README and next to
the export button, because a comment line would break Excel and CRM imports and invalidate
JSON.

## D12. Scope: Canada first

**Superseded by [D17](#d17-worldwide-search-local-terms-english-labels).** Kept for the history.

**Decision:** v1 searches Canada (`gl=ca`), validates phone numbers as Canadian, and plans in
English and Canadian French. The country is one setting (`SEARCH_COUNTRY`), so other countries
are a later change to the planner prompt and phone region, not a rewrite.

**Why:** the original tool, its fixtures and its evals are Canadian, and Quebec French is where
the planner adds the most value. Supporting every country at once would make the evals
meaningless.

## D13. Live mode needs both keys

**Decision:** without a Serper key, siteless runs in demo mode. With a Serper key but no LLM key,
it refuses to start live runs and says which variable to set, rather than guessing a plan.

**Amended by D25:** live runs no longer need the LLM key. Without it, the deterministic planner
plans from the bundled gazetteer and trade dictionary; `PLANNER=llm` still refuses to start
without `LLM_API_KEY`, with a message that names it.

## D14. Lead status lives in siteless (extended by D20)

Users triage leads (new, contacted, skipped, won) and add a note. These two columns live on
the place, are editable from the table and over the API, and are carried into exports. This is
the minimum that makes the tool usable without a CRM, and it is not a CRM.

## D15. Name

The project is renamed from "Google-Maps-Scraper" to **siteless**: it does not scrape Google,
and the old name put a trademark in the repo name. Research found an unrelated repository
created in December 2026 with the same name and a similar pitch (0 stars, README only). This is
not a blocker for a GitHub repository name, but it is flagged in [blockers.md](blockers.md) for
the maintainer to decide before publishing.

## D16. A top bar, not a sidebar, while there are three destinations (superseded by D19)

**Decision:** v1 ships a 48px top bar (wordmark, Search, Runs, Settings, then the palette, `?`
and theme toggle on the right) instead of the inverted-L sidebar in the design brief (research
section 6). The sidebar returns when the destinations outgrow one row, for example once saved
views land.

**Why:** a 232px sidebar holding three links is chrome without content, which is the opposite
of the Muji rule of removing everything that does not earn its place. Linear's density point
cuts the same way: its sidebar exists because it holds dozens of teams, projects and views,
and copying the frame without that content would only push the results table narrower. With
three destinations, a top bar keeps the full width for the table and map, and the command
palette (`⌘K`) already gives keyboard users one place for every destination. The `[` shortcut
for collapsing the sidebar is dropped with it.

## D17. Worldwide search: local terms, English labels

**Decision:** siteless searches any country. The planner resolves the region the user typed
(in any language) to an ISO 3166-1 alpha-2 country, checked against the ISO codes `phonenumbers`
supports (without its telephone-only regions AC, TA and XK; "UK" is read as GB), and refuses
with a clear message when it cannot. A name that fits places in several countries with none
clearly meant ("Springfield") is refused with a request to add the country; a well-known place
keeps the country most people mean ("Paris" is FR) unless the region says otherwise ("Paris,
Texas" is US). It proposes terms in
the languages people there search in, each tagged with a BCP-47 primary language code, and at
most 3 languages per plan; the code enforces the limit and drops unreadable codes, with a
reason, before the query cap applies. Cities carry their state, province or prefecture as
written in local addresses, or nothing. Each query sends `gl` = the plan's country and
`hl=en`; the term itself stays in the local language. Phones are parsed in the query's country,
stored in E.164 and shown in international format. Plans, runs and places store the country
(migration 0004 marks earlier rows `CA`), and dedupe never merges across countries.
`SEARCH_COUNTRY` is removed.

**Why `hl=en`:** `hl` sets the language of Google's interface, not which places match the
query. Categories are normalised from Google's category labels with a keyword table
(`categories.py`). Requesting English labels everywhere keeps that table small and testable;
a multilingual table would need keywords in every language Google localises into, and
word-start matching does not work for scripts written without spaces, such as Japanese. The
cost: Google returns English (or romanised) business names and address formatting where it
has them, so some names differ from the local signage. The French keywords already in the
table stay for cached rows from before this change. Because a niche can be typed in any
language ("Klempner"), the planner also returns it in English (`niche_en`, "plumber"), and the
run matches categories and applies the off-niche penalty on that; a plan stored before
`niche_en` existed falls back to the niche as typed.

**Why a setting was not kept as a fallback:** a default country would silently send a run
for "Springfield" to whichever country it named. Refusing and asking for "Springfield, USA"
costs the user one retry and no credits. The planner is told to return no country for such a
name instead of guessing, which is what makes the refusal reachable; the `plumber-springfield`
eval case checks it. The resolved country is also shown in the plan before a run starts.

**Evals:** 9 cases outside Canada (France, the United Kingdom, Mexico, Japan, Nigeria, Brazil,
Germany, Australia and Spain, in 6 languages besides English) join the 12 Canadian ones.
Country accuracy must be 100%; language accuracy (every expected language present, nothing
outside the expected or optional ones) must be at least 90%. See [evals.md](evals.md).

**Demo:** a synthetic Berlin plumber run ("Klempner", German terms, numbers from the range
the German regulator reserves for fiction, 030 23125 xxx) sits beside the Canadian demo.

## D18. City coordinates come from the planner, checked, not geocoded

**Decision:** the planner returns each city's centre (`lat`, `lng`) and `radius_km`, the
radius of the area that city's searches cover, in the same structured output as the city's
name. They are display data for the plan map: searches still use the city's name, so a wrong
coordinate never changes what is searched or spent. The code checks them before the plan is
stored:

- all three present and finite, latitude within ±90 and longitude within ±180, or the city
  keeps no coordinates (it stays in the plan);
- the radius is bounded to 1–50 km;
- with 3 or more located cities, a city farther from the plan's median point than both 150 km
  and 3 times the median city's distance loses its coordinates. A metro area passes (its
  cities sit within tens of kilometres), and so does a plan across a large country, whose
  cities are all far apart; a city placed in another country among neighbours does not.

All three fields are optional: plans stored before them, and cities that failed the checks,
have none, and the map then fits to the leads instead.

**Why not geocode:** Nominatim would add a network call per city to planning, a usage policy
(one request per second, an identifying User-Agent) and a cache to keep, for an answer the
model already gives for free in the call it makes anyway.

**Trade-off:** LLM coordinates can be wrong. The checks catch impossible values and a city put
far from the others, not a city misplaced by a few kilometres, a whole plan shifted together,
or a misplaced city when only 1 or 2 cities have coordinates. Those show the area in the wrong
spot on the map and nothing else. The eval recordings and demo plans carry hand-checked
coordinates, and every recorded city passes the checks.

## D19. The map is the product, with two colours

**Decision:** (supersedes D16) the home screen is a full-bleed map of every place siteless has found, and runs,
the pipeline and lists are views over it ([spec](specs/maps-platform.md)). Colour has two
jobs: red marks a lead (filled pin for no website, outlined for social only) and blue marks
what can be clicked. Everything else is neutral, and the OpenFreeMap basemap is restyled at
load into a calm palette with POI icons hidden.

**Why:** the people siteless serves already prospect by looking at a map, and an earlier
version with a colour per category and per stage was hard to read. Two meanings, two colours.

**Trade-off:** category is shown by glyph only, so telling a plumber from an electrician at a
glance needs the icon or the label. A run is no longer its own page by default; its header,
progress and filters live in the panel.

## D20. A light CRM, not an integration

**Decision:** siteless keeps stages (new, contacted, meeting, won, lost), follow-up dates,
saved lists and an activity log itself, and exports to HubSpot as before (D11). `skipped`
becomes `lost`, accepted as an alias for one release. This extends D14: status still lives in
siteless, with more of the workflow around it.

**Why:** the moment after finding a lead is calling it, and that needs a place to note the
call and a date to call back, without another tool. Syncing to a CRM both ways is a product of
its own; export covers handing off.

**Trade-off:** single user only (D8): no owners, no assignment.

## D21. Pins are GL layers, not DOM markers

**Decision:** pins, labels, clusters and the density layer are MapLibre layers over one
clustered GeoJSON source, with icons drawn to canvas once.

**Why:** DOM markers cost a node each and stutter past a few hundred; the explorer shows every
place ever found. GL layers keep 10,000 points smooth and let the map, not React, own hover
and selection state.

**Trade-off:** pin visuals are canvas images, so they are tested by unit tests of the drawing
inputs and by screenshots rather than by DOM queries.

## D22. Area searches use a point, not a city name

**Decision:** "Search this area" and a drawn circle send `{lat, lng, radius_km}`; the planner
names the area and picks country and languages from the point, and the searches use Serper's
`ll` location with a zoom derived from the radius.

**Why:** the map's visible area is often not one city (a district, two suburbs, a stretch of
coast), and a city name searches the whole city.

**Trade-off:** Serper ranks around the point but does not clip to the circle, so places just
outside it appear; they are kept and shown, since they are real leads nearby.

## D23. Pitches are drafted from the place's facts only

**Decision:** the pitch agent sees only facts siteless holds about the place, and a checker
step rejects drafts that state anything else; the result is a draft to copy, never sent.

**Why:** an invented compliment ("your award-winning service") in a cold email costs the sale.

**Trade-off:** pitches are plainer than a model left free would write.

## D24. Free by default: no paid service is required

**Decision:** siteless works with no paid service. Places come from OpenStreetMap through the
Overpass API, place names and areas resolve against a bundled GeoNames gazetteer, search
terms come from a bundled trade dictionary, and pitches from templates. Serper and an LLM
(hosted or local) are optional upgrades, each behind an interface with a free implementation.
This changes D1 and D13: without keys siteless is no longer only a demo.

**Why:** the people siteless is for are freelancers and small agencies; a tool that needs two
paid accounts before the first lead is a tool most of them never try.

**Trade-off:** OpenStreetMap lists fewer small businesses than Google, and its "no website"
means "no website tagged", which is weaker evidence than a Maps profile without one. The
interface labels the source on every place and says so. The public Overpass instance has a
usage policy; heavy users self-host it (documented).

## D25. A deterministic planner, so planning needs no LLM

**Decision:** planning has two implementations behind `PLANNER=auto|llm|deterministic` (auto:
the LLM when `LLM_API_KEY` is set). The deterministic one reads the place from a GeoNames
gazetteer (cities of more than 15,000 people, countries with their languages, first-level
divisions; CC BY 4.0) loaded into Postgres by `siteless gazetteer load`, and the terms from a
bundled dictionary of 92 local trades in 16 languages (`apps/api/src/siteless/trades.yaml`). It
returns the same `SearchPlan` under the same rules: country resolved or refused (D17), at most 3
languages, `niche_en` for the category, the query cap, and areas as one city (D22).

How it reads a place. The rules and their constants were tuned until the 30 eval cases passed,
so those scores are training scores. A held-out set of 17 cases, written after the rules were
set and never used to change them, gives the honest score (city recall 0.91, against 0.72 on the
tuned set; evals.md).

- "Name, hint, hint": hints are countries (ISO code, ISO3, English or translated name) or
  first-level divisions (name, or the code local addresses use: QC, NSW, TX).
- A country's own name or code means the country ("Mexico", "Georgia"). A translated country
  name yields to a city that is called it: "Granada" is the Spanish city, not Grenada. A division
  name means the division
  unless a city of that name lies in it ("Québec" is the city) or the city outweighs it
  ("Manchester" is the English city, not the Jamaican parish).
- Of several cities with a name, the most populous is meant only when it has 2 times the people
  of the next one more than 50 km away: Paris, France over Paris, Texas; Barcelona, Spain over
  Barcelona, Venezuela; "Springfield" and "Cambridge" are refused with the choices. Cities whose
  own name is the one typed come before cities carrying it only as an alternate name, so
  "Victoria" is not Hong Kong.
- A city brings up to 5 smaller towns of its own division whose nearest larger place it is,
  within 3 city radii (15 to 40 km), so Gatineau does not take Ottawa's suburbs. A city with
  60% of its division's people (Berlin, Mexico City) also takes towns across the line.
  Districts (GeoNames PPLX) and any place whose centre lies in the inner half of the city's
  search circle (arrondissements, wards, boroughs, whatever their code) are found by name but not
  added: the city's search covers them. Separate towns in the outer half (Laval for Montréal)
  stay, because a search by name does not reach them.
- Languages: the country's first language the dictionary has, or a curated pair for bilingual
  divisions (Quebec, New Brunswick, Catalonia, Brussels, Swiss cantons); English when the
  dictionary has none of the country's languages.
- Postal codes and addresses are refused with a pointer to the LLM planner: GeoNames postal
  data is a separate 1.5 million-row dataset, not worth loading for a convenience.

**Why:** with D24, the LLM was the last paid service a live run required. A dictionary and a
gazetteer cover the common case, cost nothing per plan, and answer in milliseconds.

**Trade-off:** the dictionary has 1 to 3 terms per trade and language, where the model writes
4 to 8 tailored ones; a trade it lacks is searched as typed. GeoNames lists no place under
15,000 people, so small towns and many suburbs are missing (an area there is named "Near" the
closest town), and its city names are sometimes English exonyms (Munich, not München), which
Google and OpenStreetMap still match. cities15000 lists alternate names without their language,
so a city is written in Japanese or Arabic only when the name's form shows the language (東京都,
القاهرة) and otherwise keeps its GeoNames name (Tripoli). Scores are in [evals.md](evals.md).


## D26. Find and the CRM are two workspaces; the CRM holds only places the user added

**Decision:** the app has two workspaces with their own layouts: Find (`/`, the full-screen map
for prospecting) and the CRM (`/crm/...`: leads table, pipeline board, lists, follow-ups and a
page per lead, with no full-screen map). A place is in the CRM when `places.crm_added_at` is set.
"Add to CRM" sets it, and so does working the place: any stage, note or follow-up change, a
list, a logged call or a drafted pitch. `PATCH /places` with `in_crm: false` takes it out. The
board, its exports and the follow-ups show CRM places only (`crm=false` on `/pipeline` shows
every place); `GET /crm/leads` returns them all with their lists and latest activity. Places
worked before this change were added by the migration.

**Why:** every place a run found used to sit on the board as New, so the board mixed thousands
of scraped places with the few being worked, and the map, board and lists shared one screen.
Prospecting and following up are different jobs; each gets its own screen.

**Trade-off:** the stage still defaults to new on every place, so "in the CRM" is a separate
flag rather than a stage. The leads table loads every CRM place at once (up to 5,000).
