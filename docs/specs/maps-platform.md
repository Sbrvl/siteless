# siteless on the map: specification

Status: accepted. Supersedes the run-page layout of [design.md](../design.md) where they differ.
Decisions referenced here (D19–D23, D26) are in [decisions.md](../decisions.md). D26 split the
app into two workspaces, Find (the map) and the CRM; the Screens section below describes that split.

## Why

siteless finds local businesses with no real website. People who sell websites prospect the way
they already look for a business: on a map. The current interface is a run page with a lead list
and a secondary map. This version makes the map the product: every lead ever found lives on one
map, you search a trade "in this area", triage a place from a card the way you would read a
business on a maps app, and follow the people you contacted through a pipeline until they buy.

The interactive mockup is [docs/prototype/index.html](../prototype/index.html) (open it through any
static server; 20 of its 34 places are invented to show density). It is the reference for layout and
behaviour. Where this spec and the mockup disagree, this spec wins.

## Goals

1. **One map of all leads.** The home screen is a full-bleed map showing every place from every
   run, filtered by viewport, presence, stage and list. A run is a way of adding places, not a
   separate world.
2. **Search where you look.** A trade typed in the search bar is planned for the place named, or
   for the visible map area ("Search this area"), or for a circle drawn on the map.
3. **A place card worth acting on.** Photo when there is one, rating, address, phone, opening
   hours, why it is a lead, the web presence check, pipeline stage, notes, follow-up, activity, and
   a drafted pitch.
4. **A light CRM.** Stages New → Contacted → Meeting → Won, plus Lost; follow-up dates with a
   "due" view; saved lists; an activity log; export of any list or stage to CSV, JSON or HubSpot.
5. **World-class quality.** Fast with thousands of places (GL layers, clustering, virtualised
   lists), keyboard-first, accessible, light and dark, phone layout, designed empty, loading and
   error states, no regressions in the existing API, MCP and exports.

## Non-goals

- Routing, turn-by-turn directions or street view: "Directions" opens the place in the user's maps
  app.
- Multi-user accounts, teams or permissions (siteless stays single-user, self-hosted: D8).
- Sending email from siteless. The pitch is drafted and copied; the user sends it.
- Recreating any maps product's branding. Look and behaviour are familiar; logos, names, colours of
  a specific brand, and icons are not copied.

## Free by default (D24)

siteless must run end to end without paying any outside service. Every paid service is an
optional upgrade, never a requirement, and the interface says which mode is on and what the
upgrade adds.

| Need | Free default (no key) | Optional upgrade |
| --- | --- | --- |
| Places | OpenStreetMap via the Overpass API (self-hostable) | Serper (Google Maps listings, more coverage, photos) |
| Place names to coordinates, areas to cities | Bundled GeoNames gazetteer (cities ≥ 15,000 people, CC-BY) loaded into Postgres | — |
| Search terms in local languages | Bundled trade dictionary (common trades × major languages) | Any OpenAI-compatible LLM, local (Ollama) or hosted |
| Pitches | Templates per channel and language | The same LLM |
| Basemap | OpenFreeMap | — |

A place source is an interface (`PlaceSource.search(term, area) -> Places`) with two
implementations; presence from OSM uses the `website`, `contact:website`, `url`,
`contact:facebook`, `contact:instagram` tags and the same host rules as Serper (D6). The planner
is an interface with a deterministic implementation and the LLM one. Demo mode stays as it is.

## Visual rules (D19)

Colour has two jobs and only two:

| Role | Colour | Used for |
| --- | --- | --- |
| Lead | red `#cf3b32` light, `#ee8b84` dark | no-website pins (filled), social-only pins (outlined), "No website" text, density layer |
| Action | blue `#2a63d4` light, `#93b4f5` dark | buttons, links, active filter, focus ring, selected tab |

Everything else is neutral greys on white (or `#202124`-family greys in dark). No other hues in the
interface: no coloured category tiles, no per-stage colours, no gradient logos. Stars are the one
exception (`#e8a317`), because a grey star does not read as a rating. Icons are Lucide (ISC) in
the interface and on the map; the prototype's icon font and colours are a sketch, not the spec.

The basemap is OpenFreeMap (no key) restyled at load into a calm palette: white minor roads with
grey casings, pale yellow motorways, soft green parks, soft blue water, faint buildings, landuse at
low opacity, POI icons hidden. Dark mode uses the same transform over the dark style. Text: Inter
(variable, self-hosted via `next/font`), sizes 12 / 13 / 14 / 16 / 20 / 22. Radius 8 (controls),
12 (cards), full (pills). Motion 150–220 ms ease-out, none under `prefers-reduced-motion`.

## Screens

### Find: the map (home, `/`)

- Full-bleed map. Floating search card top-left (logo, input, search, draw-area button).
- Trade chips to the right of the search card start a search for that trade in the visible area.
- Top-right: workspace switch **Find · CRM** (D26), runs history button, settings button.
- Left panel 408 px (collapsible to a tab; on phones a bottom sheet with three snap points):
  - with no search: "Your places" for the viewport, with the stage filter and counts;
  - after a search: the run header (trade, area, country, mode tag, progress while running,
    counts: no website, social only, contacted, places seen), filter pills (Leads only, 4.0+, Has
    phone, Not contacted), sort (Best match, Rating, Reviews, Distance
    from centre), a virtualised result list. Each row: name, rating and count, category and short
    address, presence line, phone, stage tag when not New, a photo or neutral glyph tile with the
    score, and Call / Save / Directions.
  - checkboxes appear on row hover or with `x`; a bulk bar sets stage, adds to the CRM or exports.
- Pins: one GL source with clustering. No-website = filled red pin, social-only = white pin with
  red outline, has-site = small grey dot (hidden below zoom 13 unless "Show all places" is on).
  Glyph by category. Stage badge (contacted / meeting / won) as a small neutral dot. Names as
  symbol labels from zoom 12. Hover shows a mini card; click opens the place card and flies to it.
  New places from a running search fade and drop in.
- "Search this area" appears when the map moves after a search.
- Layers button bottom-left: Default, Bright, Dark (follows theme unless chosen), Lead density
  (heatmap in the lead red), Show all places.
- Bottom-right: zoom, locate me, compass, scale. Legend bottom-right above controls.
- Running search: a dark progress card bottom-centre (queries done of total, current query,
  cancel).

### Place card (panel, replaces the list; URL `/?place=<id>`)

Hero (photo, or neutral glyph), name, rating, category, presence; tabs **Overview · Pitch ·
Activity**; action circles **Call · Save · Directions · Copy · Open in Maps**; rows address,
phone, website or "No website listed", hours, category; "Why it's a lead" with the score ring and
reasons; "Web presence check" (website, social page, maps profile); "Pipeline" stage stepper,
note, follow-up (in 3 days, next week, pick a date). Previous / next in the current list with
`k` / `j`.

### CRM (`/crm/...`, D26)

A plain page with a sidebar, no full-screen map. It holds only the places the user added
(`crm_added_at`): "Add to CRM", or working a place (stage, note, follow-up, list, call, pitch).
The old `/pipeline` and `/lists` addresses redirect here.

- **Leads** (`/crm/leads`): a table of every CRM place, with search, filters, sort, a selection
  and export (all, the rows shown, or the selected ones).
- **Lead page** (`/crm/leads/<id>`): the place card's content on a page, with a small static
  map preview.
- **Pipeline** (`/crm/pipeline`): columns New, Contacted, Meeting, Won, Lost with counts. Cards:
  name, city, rating, presence, score, follow-up chip (bold with a clock icon when due today or
  overdue, neutral otherwise; red stays reserved for leads). Drag between columns; keyboard:
  focus a card and press `1`–`5`, or use its "Move to" menu. Filters: list, presence, search
  text. Export the board.
- **Lists** (`/crm/lists`, `/crm/lists/<id>`): named lists of places ("Laval plumbers to call",
  "Won 2026"). Create, rename, delete, add from the card, the leads table or the board.
- **Follow-ups** (`/crm/follow-ups`): places due today, overdue, or due in the next seven days.

### Runs, Settings

Runs move into a history drawer (button top-right): each run with trade, area, date, counts, open
and run again. Settings keeps keys status and limits, and adds the default map style.

## Keyboard

`/` search · `⌘K` commands · `j` / `k` next / previous place · `Enter` open · `Esc` close ·
`1`–`5` set the status of the open or focused place (also on a focused board card) · `s` add to
the CRM · `x` select · `e` export · `g m` Find · `g c` CRM leads · `g p` pipeline · `g l` lists ·
`g f` follow-ups ·
`?` (or the help button) shortcuts help. Shortcuts never fire while typing or inside a menu or
dialog, and Settings has a switch that turns off single-key shortcuts (WCAG 2.1.4); `⌘K` and
`Esc` stay on. Every shortcut has a visible control too, so none is the only way to do something.

## API (FastAPI, all JSON, typed with Pydantic, documented in OpenAPI)

Existing routes keep their contracts except where marked. New and changed:

### Places (PR A, migration `0005_place_details.sql`)

- Store per place from Serper: `thumbnail_url`, `opening_hours` (JSON: day → text, shown as
  text; no "open now", since the place's time zone is not known), `price_level`, `description`,
  `maps_url` (built from `cid`). Demo fixtures get none; the UI shows the neutral glyph.
- Photos are served by the API, not hot-linked: `GET /places/{id}/photo` fetches the thumbnail
  server-side (allow-listed image hosts, size and type checked, timeout), caches it for 7 days,
  and returns 404 when there is none or it fails, so the browser never contacts the image host
  (no IP or referrer leak, no expired links) and the web CSP keeps `img-src 'self' data: blob:`.
- `GET /places?bbox=w,s,e,n&presence=&status=&list_id=&q=&sort=&near=lat,lng&limit=&cursor=`:
  places across all runs. Score, reasons and presence are per run (D9); the explorer shows each
  place's values from the latest run that saw it, and that is what filters and sorts use.
  `presence` defaults to "lead" (none or social_only); `presence=any` adds has-site places.
  `sort` is one of `score` (default), `rating`, `reviews`, `name`, `distance` (requires `near`),
  always with `id` as the tiebreaker and nulls last, keyset-paginated with an opaque cursor;
  `limit` 1–500 (default 200). A bbox with west > east crosses the antimeridian and is split.
  Places without coordinates match only when no bbox is given. `counts` (by presence and status)
  use the same filters including the bbox, without the limit. `list_id` arrives with PR B.
  Errors use the existing shape (`{"detail": "..."}`, 404 / 409 / 422) with a message that says
  what to change.
- `GET /places/{id}`: full detail, including the runs it was seen in.
- Area plans: `POST /plans` accepts either `where` (as today) or `area: {lat, lng, radius_km}`
  (radius 0.5–50; the web sends the visible area's radius capped at 50 km and says so when it
  caps). The planner resolves the country and languages from the point, and the plan
  has one city: the area, named by the planner, with the given centre and radius. Searches for an
  area use Serper's `ll` location (`@lat,lng,<zoom>z`, zoom from the radius) instead of a city
  name. Demo mode answers an area plan whose centre is within 30 km of a recorded demo plan's city with
  that plan restricted to the cities inside the area (or the nearest one), and refuses others
  with the demo-searches message.

### CRM (PR B, migration `0006_pipeline.sql`)

- The field keeps its name, `status`, everywhere (API, CSV column, MCP); "stage" is only the
  interface word for it. Values: `new`, `contacted`, `meeting`, `won`, `lost`. Existing `skipped`
  rows become `lost`. For one release `skipped` is accepted wherever a status is an input
  (`PATCH /places/{id}`, bulk `PATCH /places`, `status=` filters) and is normalised to `lost`; it
  is never returned. OpenAPI documents it as deprecated.
- `follow_up_at` (date, nullable) on the lead; `PATCH /places/{id}` and bulk `PATCH /places`
  accept it.
- `activity` table: `id, place_id, kind (status|note|call|follow_up|list|pitch), detail jsonb,
  created_at`. Stage, note, follow-up and list changes write rows in the same transaction.
  `GET /places/{id}/activity` (newest first, paginated); `POST /places/{id}/activity` logs a call
  `{kind: "call", outcome: "no_answer"|"talked"|"voicemail", note?}`.
- `GET /pipeline?list_id=&presence=&q=` → columns with counts and cards (capped per column, with
  a cursor per column).
- `GET /follow-ups?due=today|overdue|week&today=YYYY-MM-DD`: `today` is the caller's local date
  (required), so "due today" matches the user's day whatever the server's time zone. Dates are
  calendar dates, not instants.
- Lists: `GET/POST /lists`, `PATCH/DELETE /lists/{id}`, `POST /lists/{id}/places {ids}` to add,
  `POST /lists/{id}/places/remove {ids}` to remove (no request bodies on DELETE). Names unique
  case-insensitively (409 on a clash), 1–80 chars (422 otherwise); unknown list 404; ids 1–500
  per call, unknown ids 422 naming them.
- Exports (`/runs/{id}/export`) keep the `status` column (with the new values) and gain
  `follow_up_at`; new `GET /lists/{id}/export` and `GET /pipeline/export?status=` with the same formats (D11 escaping).
- MCP: `get_pipeline` and `add_to_list` tools.

### Pitch (PR E, migration `0007_pitches.sql`)

- `POST /places/{id}/pitch {channel: "email"|"call", language?}` drafts an outreach pitch from a
  template per channel and language, or, when an LLM is configured, with an
  OpenAI Agents SDK agent from the place's facts only (name, category, city, rating, reviews,
  presence signals). A checker step rejects drafts that state facts not in the input (prices,
  awards, claims about the owner) and retries once. Stored in `pitches` (latest per place and
  channel); `GET /places/{id}/pitch?channel=` returns it. Language defaults to the first
  language of the plan of the latest run that found the place (D17), else English.
- Demo mode (DEMO_MODE=true) always uses the templates, whatever PITCH_DRAFTER says: they are
  deterministic and free, so demo leads need no recorded pitches.
- Evals (`evals/pitch/`): 20 cases, thresholds in CI: no invented facts 100%, uses the business
  name and city 100%, length within channel limits 100%, LLM-judged usefulness ≥ 0.8 (live only).
- MCP: `draft_pitch`.

## Web architecture

- Map engine (PR C, `src/components/map/`): `LeadMap` owns one MapLibre map. Pins are GL symbol
  layers over a clustered GeoJSON source; icons are drawn once to canvas from Lucide paths and
  registered with `addImage` (pixel ratio aware). Selection and hover use feature-state. Basemap
  restyling is a pure function `calmStyle(style, theme)` with unit tests. Props:
  `places, selectedId, hoveredId, onSelect, onHover, onMoveEnd(bbox), fit, layers, drawing,
  onDrawn(area), planAreas`. No DOM markers.
- Data (`src/lib/api/`): TanStack Query hooks per resource (`usePlaces(bbox, filters)`,
  `usePlace(id)`, `usePipeline`, `useLists`, `useActivity`, `usePitch`), optimistic stage and
  list updates with rollback and invalidation, SSE for running searches (existing).
- State in the URL: view, bbox (rounded), filters, selected place, open list. Reload restores the
  screen; back and forward work.
- Lists of places virtualised with `@tanstack/react-virtual`. Board drag and drop with
  `@dnd-kit/core` and its keyboard sensor.
- Old run, table and plan screens that the new shell replaces are deleted in the PR that replaces
  them, with their tests; their behaviour moves, it is not kept twice.

## Quality bar (every PR)

- TDD. API: ruff, ruff format, mypy strict, pytest against Postgres. Web: eslint, prettier, tsc
  strict, vitest, Playwright (smoke and stack). CI green before merge.
- No `any`, no `eslint-disable` without a reason on the line, no dead code, no TODO without an
  issue, no `print`/`console.log`, no silent catch, components under ~200 lines, hooks and pure
  functions extracted and tested.
- Every screen state designed: empty, loading (skeletons), error with a retry, offline.
- Accessibility: roles and names on every control, focus visible, focus returns after closing,
  map pins reachable from the list, contrast AA in both themes.
- Screenshots before and after for UI PRs, at 1440 and 390, light and dark.

## Delivery

| PR | Scope | Depends on |
| --- | --- | --- |
| A | API places explorer, details, area plans (0005) | — |
| B | API pipeline CRM: stages, follow-ups, activity, lists, exports, MCP (0006) | — (merges after A) |
| C | Web map engine and calm basemap, swapped into the current pages | — |
| D | Web shell, panel, place card, explorer home, bulk | A, B, C |
| E | API pitches: templates by default, optional LLM agent, evals, MCP (0007) | B |
| F | Web pipeline board, lists, follow-ups, activity, pitch tab | D, E |
| G | Web search this area, draw area, plan on the map, runs drawer | D |
| I | API free place source: OpenStreetMap via Overpass, source selection, presence from tags | A |
| J | API offline gazetteer and deterministic planner with the trade dictionary; LLM optional | A |
| H | E2E, screenshots, design review, demo GIF and video, README | all |
