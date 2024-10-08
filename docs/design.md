# Design: a map and a lead database

siteless works like a map you search and a lead database you work through. They are two views of the same run. This page describes the shipped web app (`apps/web`); screenshots of every screen and state are in [`screenshots/states/`](screenshots/states/), named `<screen>-<1440|390>-<light|dark>.png`.

## Direction

**Map view** follows the Google Maps pattern:

- The map is full-bleed.
- The search box reads "Trade in Place" and has an ink Plan button. With no runs it floats top-left over the world map; otherwise it sits at the top of the pane.
- A pane attached to the left edge holds the recent runs, the plan, a run's results or a place card.
- Pins and result rows stay in sync: hovering one rings the other.

**Table view** follows the Apollo pattern:

- The table lists the same run's leads, densely.
- A rail of collapsible facets with counts sits on the left. Applied filters show as removable chips.
- Rows have checkboxes, and a floating bulk bar acts on the selection.
- The header holds a run switcher; the tools hold sort and a column chooser.

Only their patterns are taken, not their look: no Google blue, Material elevation, Apollo yellow, round buttons or pill chips. The visual system is siteless's own:

- IBM Plex Sans and Plex Mono, self-hosted by `next/font` (no runtime font requests).
- Cool greys, with near-black ink for primary actions.
- One chart-magenta accent, used only where it means something.
- Hairlines, 2–6 px radii, rectangular segmented controls.
- Plain copy that leads with cost.

**Why magenta.** Nautical and aeronautical charts print what is added on top of the base map in magenta. siteless does the same thing: it marks gaps on an existing map. No basemap uses magenta, so a pin never reads as a map feature.

## Board citations

| Decision | Source |
|---|---|
| Full-bleed map, search over the map, results pane on the left, place card in the pane, pins synced with the list, quick toggles over the map | **Google Maps** (interaction model) |
| Facet rail with counts, applied-filter chips, dense table, checkboxes, bulk action bar, column chooser, run switcher | **Apollo.io** (lead database) |
| Density, j/k and 1–4 keys, aligned numeric columns, hairline rows | **Linear**, **Notion** tables |
| Two fields, "Trade in Place" | **Airbnb**: the search clarity, not the pill shape |
| Cool neutrals, one accent, nothing decorative | **Muji** |
| One family with its mono, a 5-step scale | **Pentagram** |
| 150–250 ms ease-out, motion only on state change, reduced motion respected | **Apple** HIG |
| Empty state: one sentence and three numbered steps | **Duolingo** (say what happens next) |
| Pane content swaps; hovering a row highlights its pin and the reverse | **Framer** |

## Tokens

All tokens live in `apps/web/src/app/globals.css`: light on `:root`, dark on `.dark` (next-themes, system by default). Contrast ratios are WCAG 2.x on `--bg` / `--bg-subtle` / `--bg-active`.

| Token | Light | Dark | Use |
|---|---|---|---|
| `--bg` | `#ffffff` | `#111214` | panes, tables |
| `--bg-subtle` | `#f6f7f8` | `#16181b` | facet rail, picked rows |
| `--bg-hover` | `#eff1f3` | `#1d2024` | hover; the row whose pin is hovered |
| `--bg-active` | `#e6e9ec` | `#25282d` | selected row, pressed segment |
| `--line` / `--line-strong` | `#e3e6e9` / `#cdd2d7` | `#26292e` / `#33373d` | hairlines, borders of floating controls |
| `--line-control` | `#868c95` (3.4:1) | `#6d737c` (3.9:1) | inputs, checkboxes (WCAG 1.4.11) |
| `--text` | `#121417` | `#e8eaed` | body; the words "No website" |
| `--text-2` | `#50565e` | `#a4aab2` | secondary; the words "Social only" |
| `--text-3` | `#61676f` (5.7:1) | `#8d939b` (6.1:1) | meta, column heads |
| `--ink` / `--ink-fg` | `#121417` / `#fff` | `#e8eaed` / `#111214` | primary button, bulk bar, toast, pressed map toggle, facet badge |
| `--accent` | `#b8155f` (6.3:1) | `#e0699f` (6.0:1) | progress, live dot, arrival bar, focus ring (until the shell moves to `--lead` / `--action`) |
| `--lead` | `#d93025` | `#f28b82` | map pins, cluster rings, the density layer, the map legend (D19) |
| `--action` | `#1a5fd0` | `#8ab4f8` | map chrome: chosen layer, focus ring, the circle being drawn (D19) |
| `--social` | `#8a5800` | `#d1a253` | the @ icon, "Stopped at limit" |
| `--won` / `--danger` | `#146c40` / `#b3261e` | `#55c287` / `#ff7a6e` | Won, key set / failed, missing key |
| map land / water | `#eceff1` / `#d6dfe6` | `#191b1e` / `#0d1115` | the world map and the space behind a loading tile map |

**Accent budget.** The accent appears only on the no-website icon, lead pins, the run progress line and top-bar meter, the live dot and live-run square, the 2 px "found in the last 5 s" bar on result rows, and the focus ring. It never appears on buttons, toggles, chips, links or scores.

**Presence never relies on colour alone:**

| Presence | Icon | Word | Pin |
|---|---|---|---|
| `none` | slashed circle, in the accent | "No website", 500, `--text` | filled red pin, white category glyph |
| `social_only` | @, in ochre | "Social only", 400, `--text-2` | white pin, red outline and glyph |
| `has_site` | globe | "Has website", `--text-3` | grey dot, shown with "Show all places" or from zoom 13 |

### The map (`components/map`, D19, D21)

One `LeadMap` draws every tile map. The OpenFreeMap style (liberty for light, dark for dark) is
restyled at load by `calmStyle(style, theme)`: white roads with grey casings, pale yellow
motorways, soft green parks, soft blue water, faint buildings and landuse, POI icons hidden. Places
are one clustered GeoJSON source under GL symbol layers; pins, dots, cluster bubbles and stage
badges are drawn once to canvas from Lucide paths at the screen's pixel ratio. Hover and selection
are feature-state; names label pins from zoom 12 with a halo of the map's ground. The layers button
(bottom left) picks Default, Bright or Dark and toggles Lead density and Show all places, saved in
this browser. Compass, locate, zoom and scale sit bottom right under the legend; on a phone,
compass, locate and layers move to the top right and zoom is a pinch.

### Type

Plex Sans 400/500/600 and Plex Mono 400/500, latin and latin-ext. Tabular figures are on globally. No display serif, no italics. Mono is for values only: numbers, ratings, phone numbers, country codes, env names and the plain lowercase "siteless" wordmark.

| Size / line height | Use |
|---|---|
| 11/16 | kbd, map labels |
| 12/16 | meta, chips, facets |
| 13/20 | base, table cells, search input |
| 15/22 | pane and run titles |
| 20/28 | place name, page title |

### Spacing, radii, shadows, sizes

- A 4 px grid. Pane gutter 16. Map overlays are inset 12.
- Radii: 2 px tags, chips, checkboxes; 4 px buttons, inputs, map toggles; 6 px search box, menus, toasts, bulk bar, the top corners of the mobile sheet.
- Hairlines everywhere, except controls floating over the map (search box, toggles, legend, zoom, bulk bar, toast), which get `--float-shadow`. Menus get `--menu-shadow`.
- Top bar 44, search box 44, pane 408 wide, facet rail 248, controls 28 (36 on mobile), table rows 32 (44 on mobile), result rows 64, map toggles 30, zoom buttons 32.

### Motion

Ease `cubic-bezier(.2,0,0,1)`. 150 ms for hover, press and chevrons; 200 ms for the pane content swap, the bulk bar rising in and the sheet snap; 250 ms for row arrival, progress width and short pans. The arrival bar fades over 5 s. Under `prefers-reduced-motion` everything becomes a fade and map moves are instant.

## Screens

| Screen | What it shows |
|---|---|
| Home, first visit | The world map (Equal Earth, Natural Earth 110 m, pre-projected by `scripts/world-land.mjs`). The same pane as with runs, with one sentence and three numbered steps in place of the run list, so the search box never moves (or loses what was typed) when the runs arrive. |
| Home with runs | **Pane:** search box; a callout when the API is down or the planner key is missing in live mode; "Recent runs" with "All n runs"; one row per run with "trade in Place CC", status, "n leads · n new" and the date. **Map:** an ink square labelled "City n" at each run's `center`; a running run's square is in the accent. |
| Plan | **Pane:** filled search box; the header confirms region and languages and says "nothing spent yet"; terms grouped by language; dropped terms struck through with the reviewer's reason; cities with region; the cost ledger against the server limits. Footer: "Plan again" and "Start run · n credits" ("free" in demo mode). **Map:** fitted to the plan, each city drawn as a dashed search area labelled with its query count. While planning: spinner, elapsed seconds, one honest line, skeleton sections, Start disabled, Cancel. |
| Run, map view | **Pane header:** run switcher, country, status, sample-data tag in demo mode; Queries x/N, Credits, Leads, No site; the 2 px progress line; "Last query: '…' · n places · n s ago" from `query_done`. **Tools:** Map/Table, Filters (count), Export; chips with "n of N · by score"; the results list. **Over the map:** toggles No website, Social only, New in this run, each with a count; legend; zoom. |
| Run, table view | **Header:** switcher, status, when, queries, credits and cost, "Run again", Export. **Facet rail:** Presence, Score, Status, City, New in this run, Rating, Reviews, Category. **Main:** chips with "Clear"; the view toggle, "n of N leads", sort, Columns; the table; the bulk bar. Opening a lead shows the place card in a drawer on the right. |
| Place card | Back bar ("n results", "3 of n", previous/next, close); name, rating ★ (count) · category · city, presence with its source, score n/100; Call, Copy phone, the social or site link named from its host, Google Maps (each hidden when its data is missing); status as a segmented control and the autosaved note; address, phone, link, category; "Why n" as the scorer's sentences; "Found in this run · first seen · last seen". |
| Runs | Status segments (All, Running, Done, Problems), country, text filter; columns trade, place, status, leads, new, queries, credits, cost, started, took; a totals row; failures explained inline with "Run again". |
| Settings | Keys (set or missing, from `/health`) with "Check again"; mode; limits from `/health.limits`; theme; the view runs open in; the default export format. |
| States | Skeleton rows at the real row height; empty states that say what to do next; error callouts with the exact fix and a retry. |

## Mobile (below 760 px)

- The map fills the screen under the top bar and the search floats at the top. Map toggles scroll sideways; the legend and zoom are hidden (pinch zooms).
- The pane becomes a bottom sheet with a handle. It opens at 56 % for results and 78 % for a place card or the plan, and snaps to 56 / 78 / 100 % when dragged; a tap on the handle steps through them.
- When a lead is selected, the map pans so its pin sits above the sheet.
- **Table:** the rail becomes a "Filters (n)" button that opens a full-screen sheet ending in "Show n leads". Columns are trimmed to checkbox, Score, Name and Presence. The bulk bar is fixed near the bottom edge and wraps; the table has bottom padding so it never hides the last row.
- History and settings scroll as normal pages.

## Behaviour

- **One filter state** drives the map toggles, facets and chips (`lib/leads.ts`). Facet counts are computed with every other facet applied, so a count says what ticking that option would show. Leads with a website are hidden unless ticked in. Filters chosen in the search URL carry over to the run.
- **Status changes** are optimistic: an in-flight leads refetch is cancelled so it cannot paint the old status back, a failed save rolls back, and the toast offers Undo (also ⌘Z), which restores each lead's own previous status. Bulk changes are one `PATCH /places` per status.
- **Live runs** stream over SSE with reconnection and backoff; a terminal status from `GET /runs/{id}` wins over a stale stream. Leads that arrive get the arrival bar on their row and a halo on their pin for 5 s.
- **Export** downloads CSV, JSON or HubSpot CSV from the API, the default format first; "Export selected" passes `ids=` and is only offered when something is selected.
- **Focus** moves into the place card on open and back to the lead's row on close. Enter is left to the focused control on buttons, links and fields.

## Keyboard

| Key | Action |
|---|---|
| `/` | focus Trade |
| `↵` | plan; on the plan, start the run unless a control has focus |
| `⌘↵` | start the run |
| `⌘K` | command palette |
| `?` | shortcuts sheet |
| `⌘⇧L` | light or dark |
| `v` | switch Map / Table |
| `f` | open and focus the filters |
| `j` / `k` | next / previous lead (the map follows) |
| `↵` / `Esc` | open / close the place card |
| `x` | select the lead (table) |
| `⇧`-click | select a range |
| `1`–`4` | New, Contacted, Skipped, Won, for the lead or the whole selection |
| `n` | focus the note |
| `e` | export in the default format |
| `⌘Z` | undo the last status change |

On screen, the top bar shows ⌘K, the map pane's footer "j k move" and the table's footer "x select · 1–4 status" (desktop only); everything else is in the `?` sheet.

## What the UI deliberately leaves out

| Feature | Why |
|---|---|
| Plan edits (term and city checkboxes, "Add term", "Keep anyway") | `POST /runs` takes only a `plan_id`; there is no `PATCH /plans`. The plan is read-only with "Plan again". |
| Credit balance, monthly cap, delete all data | No endpoint. |
| Saved lists and a cross-run lead database | No tables or routes; the switcher lists runs and the place card says "Found in this run". |
| Opening hours, phone type, per-reason points | Not stored or not returned. |
| "Search this area" | The planner takes a place name, not a bounding box. |
| Plan progress steps | `POST /plans` is a single request, so loading shows elapsed time and one honest line. |
