# Design system

siteless is a maps product for finding leads, in two workspaces (D26). Find is a full-bleed calm
map, a floating search, a results panel on the left and a place card worth acting on; the CRM is
a plain page with a sidebar, the leads table, lead pages, the pipeline, lists and follow-ups. This
page is the system those screens are built from. The screens themselves are specified in
[specs/maps-platform.md](specs/maps-platform.md); the decisions behind the look are D19 (two
colours) and D21 (pins as GL layers) in [decisions.md](decisions.md).

Every component and state is on one page, **`/design`** in the running web app (linked from no
navigation; `robots: noindex`). Its screenshots at 1440 px are in
[`screenshots/design-system/`](screenshots/design-system/), regenerated with
`node scripts/design-screens.mjs` against `pnpm start` (no API needed).

| Light | Dark |
| --- | --- |
| ![The composed results panel and place card, light](screenshots/design-system/composition-light.png) | ![The same, dark](screenshots/design-system/composition-dark.png) |

Full pages: [light](screenshots/design-system/design-1440-light.png) ·
[dark](screenshots/design-system/design-1440-dark.png).

## The rule: two colours, two meanings

Colour has two jobs and only two.

| Role | Light | Dark | Used for |
| --- | --- | --- | --- |
| **Lead** `--lead` | `#cf3b32` | `#ee8b84` | No-website pins (filled), social-only pins (outlined), the words "No website" and "No website listed", the no-website count, the lead-density layer |
| **Action** `--action` | `#2a63d4` | `#93b4f5` | Buttons, links, the active filter pill and trade chip, the current workspace and segment, the focus ring, the place card's row icons |

Everything else is a neutral grey on white (or on `#202124` in dark). Stars (`#e8a317`) are the
single exception, because a grey star does not read as a rating.

**Do**

- Mark a place as a lead with red, and nothing else with red.
- Mark what can be clicked with blue: a secondary button is a hairline with blue text, a pressed
  pill is the soft blue fill.
- Tell categories apart by glyph and stages by word and glyph. A stage is a grey `StatusTag`;
  the current stage in the stepper is filled in ink.
- Say what went wrong in grey, with the exact fix and a Retry.

**Don't**

- Don't make a red button. Nothing in siteless is removed without an Undo, so a destructive
  action is a secondary or quiet button with a clear label.
- Don't colour a category tile, a stage column, a chart series or a status dot.
- Don't use red for errors or warnings, or blue for decoration (a heading, an illustration).
- Don't add a third hue for "success": a won lead is a word and a badge glyph.

The logo mark is the one place red appears outside a lead, and it is drawn as a pin, so it means
the same thing.

## Tokens

All tokens are CSS custom properties in
[`apps/web/src/styles/tokens.css`](../apps/web/src/styles/tokens.css), imported by
`globals.css`. Light is on `:root` and `.light`, dark on `.dark`; next-themes sets the class on
`<html>`, and any element with either class re-themes its subtree. Tailwind reads them through
`@theme inline`, and its default colour, text, radius and shadow scales are reset so only the
system's steps exist (`bg-surface-2`, `text-fg-3`, `rounded-lg`, `shadow-2`, …). The pre-D19
token names (`--bg`, `--line`, `--ink-fg`, …) are aliased onto the new palette until the screens
that read them are replaced.

### Colour

Contrast is WCAG 2.x against `--surface`, with `--surface-2` in brackets where text sits on it.

| Token | Light | Dark | Use | Contrast (light / dark) |
| --- | --- | --- | --- | --- |
| `--surface` | `#ffffff` | `#202124` | panels, cards, menus | |
| `--surface-2` | `#f8f9fa` | `#28292c` | row hover, sunken areas | |
| `--surface-3` | `#f1f3f4` | `#303134` | glyph tiles, skeletons, tags, menu highlight | |
| `--surface-4` | `#e8eaed` | `#3c4043` | score ring track, disabled fill | |
| `--border` | `#e8eaed` | `#3c4043` | hairlines between rows and sections | |
| `--border-control` | `#dadce0` | `#5f6368` | outlines of pills, buttons, the stepper | |
| `--border-strong` | `#80868b` | `#9aa0a6` | text inputs (WCAG 1.4.11) | 3.7 / 6.1 |
| `--fg` | `#202124` | `#e8eaed` | names, body | 16.1 / 13.4 |
| `--fg-2` | `#5f6368` | `#bdc1c6` | secondary text, "Social page only" | 6.1 / 8.9 |
| `--fg-3` | `#6a6f74` | `#9aa0a6` | meta lines, captions | 5.1 (4.8) / 6.1 (5.5) |
| `--lead` | `#cf3b32` | `#ee8b84` | see the rule above | 4.9 (4.6) / 6.6 (6.0) |
| `--action` | `#2a63d4` | `#93b4f5` | see the rule above | 5.5 / 7.7 |
| `--on-action` | `#ffffff` | `#202124` | text on a filled action | 5.5 / 7.7 |
| `--action-soft` | `#e8f0fe` | `#2b3a55` | pressed pill, chip, segment; secondary hover | |
| `--action-strong` | `#1f4fae` | `#aecbfa` | text on `--action-soft` | 6.6 / 6.9 |
| `--ink` / `--on-ink` | `#202124` / `#e8eaed` | `#e8eaed` / `#202124` | toast, tooltip, current stage, progress card | 13.4 |
| `--action-on-ink` | `#93b4f5` | `#2a63d4` | Undo on the toast | 7.7 / 4.5 |
| `--star` | `#e8a317` | `#e8a317` | rating stars (decorative: the number is the text) | |
| `--focus` | `--action` | `--action` | the focus outline | |
| `--scrim` | `rgb(32 33 36 / .32)` | `rgb(0 0 0 / .56)` | behind drawers and dialogs | |

### Type

Inter, variable, self-hosted by `next/font/google`: the file is downloaded at build time and
served from the app's own origin, so there is no runtime request to a font host. Tabular figures
are on everywhere, so ratings, counts and scores line up. There is no webfont mono; token names
and code use the system monospace stack.

| Size / line | Class | Use |
| --- | --- | --- |
| 22 / 28 | `text-2xl` semibold | place name on the card |
| 20 / 28 | `text-xl` semibold | run title, drawer title |
| 16 / 24 | `text-lg` semibold | section headings, a result row's name |
| 14 / 20 | `text-base` | body, rows, menu items |
| 13 / 18 | `text-sm` | meta lines, pills, buttons |
| 12 / 16 | `text-xs` | captions, tags, tooltips, key caps |

### Space, size, radius, elevation, stacking

- **Space** is Tailwind's 4 px step (`p-4` = 16 px). Panels use 20–24 px side padding, rows 14 px
  vertical.
- **Sizes**: `--panel-width` 408 px, `--search-height` 48 px, `--control-height` 36 px,
  `--pill-height` 32 px.
- **Radius**: 8 px (`rounded-md`) on inputs, the stepper and menu items; 12 px (`rounded-lg`) on
  cards, menus and popovers; full on buttons, pills, chips and the search card, as in a maps app.
- **Elevation**: the soft two-layer maps shadow at three heights. `shadow-1` for tooltips and
  hover cards; `shadow-2` for anything floating on the map (search, chips, workspace switch,
  map controls); `shadow-3` for menus, popovers, the sheet and dialogs; `shadow-panel` for the left
  panel's edge. Inside a panel, separation is a hairline, never a shadow.
- **Stacking** (`--z-*`): map chrome 10, panel 20, sheet 30, overlay 40, modal 50, popover 60,
  toast 70, tooltip 80.

### Motion

| Token | Value | Use |
| --- | --- | --- |
| `--duration-fast` | 150 ms | hover, press, colour |
| `--duration-base` | 180 ms | menus and popovers entering (`animate-enter`: fade and 97 % scale) |
| `--duration-slow` | 220 ms | panels, drawers, the sheet settling, toasts rising |
| `--ease-standard` | `cubic-bezier(0.2, 0, 0, 1)` | everything entering or moving |
| `--ease-exit` | `cubic-bezier(0.4, 0, 1, 1)` | leaving |

Motion only marks a change of state. Under `prefers-reduced-motion: reduce` the durations are
zero and every animation and transition is cut to a frame, so nothing slides, scales or pulses.

## Components

All in [`apps/web/src/components/ui/`](../apps/web/src/components/ui/), each tested for its
roles, names and keys. Icons are [Lucide](https://lucide.dev) (ISC), imported one by one so only
the icons used ship. Menus, popovers, tooltips, tabs and dialogs are Radix primitives, styled
here.

| Component | What it is | Accessibility and keys |
| --- | --- | --- |
| `Button` | `primary` (filled blue, one per view), `secondary` (hairline, blue text), `quiet` (grey text); `sm` 32 px, `md` 36 px; optional icon; `loading` | Native button, `type="button"` by default; `loading` disables it and sets `aria-busy` while keeping its colours |
| `IconButton` | Round icon-only button: `quiet`, `floating` (white map control), `action` | `label` is required: it is the accessible name and the tooltip; an optional `shortcut` shows in the tooltip; `aria-pressed` for toggles |
| `CircleAction` | The labelled circles on the place card (Call filled, Add to CRM or In CRM, Directions, Copy, Maps) and the lead page (Call, Lists, Directions, Copy, Maps) | A link when given `href` (`external` opens a new tab with `noopener`), a button otherwise; the visible label is the name |
| `Pill` | Filter pill: pressed turns soft blue and its icon becomes a check; `menu` adds a chevron | `aria-pressed` when it is a toggle, a plain button when it opens a menu |
| `Chip` | Trade chip floating on the map | Toggle button with `aria-pressed` |
| `Segmented` | A pick of a few: the pitch's Email · Call, the board's stage on a phone, the theme and export format in Settings | `radiogroup` with one tab stop; arrows move and select; Home and End |
| `Tabs` | Underlined in blue; on `/design` only, no screen uses it now | Radix tabs: arrows, panels named by their tab |
| `Stepper` | Pipeline stage, the current one in ink | `radiogroup` like `Segmented`; the app adds keys 1–5 |
| `Card`, `Panel`, `PanelSection` | 12 px surfaces; the 408 px left panel; a titled band over a hairline | `Panel` is a named `aside` landmark; sections have `h3` headings |
| `Sheet` | Phone bottom sheet with peek, half and full snaps | A named region. Drag the handle (a fling moves one step), tap it to cycle, or focus it and press ↑ / ↓; the handle's name says the current height |
| `Drawer` | Modal side drawer (runs history) | Radix dialog: title and description, focus trap, Esc; focus lands on the drawer and returns to the opener |
| `Menu` | Dropdown with items, radio items, labels, separators and shortcuts | Radix: typeahead, arrows, Esc, focus returns |
| `Popover` | Non-modal floating panel (layers, the date picker) | Radix: Esc and an outside click close it, focus returns |
| `Tooltip` | Short ink label | Opens on hover and on keyboard focus; never the only copy of information |
| `Toast` | Ink snackbar with an action (Undo) and Dismiss | Rendered by the app's `Toaster` in a polite live region; ⌘Z runs the action |
| `Skeleton`, `SkeletonList` | Pulsing placeholders at the result row's shape | One labelled `status`; the blocks are hidden from screen readers |
| `EmptyState` | Neutral glyph, title, one line, the way forward | A heading and the actions |
| `ErrorState` | What failed, the exact fix, Retry | `role="alert"`; Retry shows progress while retrying |
| `Kbd` | Key cap in the surrounding text colour | `<kbd>` |
| `Stars` | "4.6 ★★★★½ (128)", to the nearest half star | One `img` named "Rated 4.6 out of 5, 128 reviews" |
| `ScoreRing` | The lead score as an ink ring | `img` named "Lead score 82 out of 100" |
| `PresenceLabel` | No website (red) · Social page only · Has a website | Word and glyph; colour is never the only signal |
| `StatusTag` | Grey stage tag with a glyph; exports `STAGES` and `Stage` | Text |
| `DatePicker` | Follow-up date: quick picks (tomorrow, in 3 days, next Monday, in 2 weeks), a Monday-first calendar, Clear | The trigger is named "Follow-up: Tue, Dec 22". The calendar is an ARIA grid with one tab stop: arrows by day and week, Home and End to the week's ends, Page Up and Down by month (with Shift by year), Enter picks; past days are `aria-disabled` |

Dates are `YYYY-MM-DD` strings calculated in UTC, because a follow-up is a calendar day, not an
instant ([`calendar.ts`](../apps/web/src/components/ui/calendar.ts)); "today" is the user's local
date.

## The map (`components/map`, D19, D21)

One `LeadMap` draws every tile map. The OpenFreeMap style (liberty for light, dark for dark) is
restyled at load by `calmStyle(style, theme)`: white roads with grey casings, pale yellow
motorways, soft green parks, soft blue water, faint buildings and landuse, POI icons hidden. Places
are one clustered GeoJSON source under GL symbol layers; pins, dots, cluster bubbles and stage
badges are drawn once to canvas from Lucide paths at the screen's pixel ratio. A no-website place is
a filled red pin with a white category glyph, a social-only place a white pin with a red outline,
and a place with a website a small grey dot shown with "Show all places" or from zoom 13. Hover and
selection are feature-state; names label pins from zoom 12 with a halo of the map's ground. The
layers button (bottom left) picks Default, Bright or Dark and toggles Lead density and Show all
places, saved in this browser. Compass, locate, zoom and scale sit bottom right under the legend; on
a phone, compass, locate and layers move to the top right and zoom is a pinch. The canvas cannot
read CSS variables, so `components/map/palette.ts` repeats the lead and action values; change both
together.

## The shell (`components/shell`, `components/crm`, D19, D20, D26)

Two workspaces, switched by the Find · CRM links at the top of every screen (`g m`, `g c`).

**Find** is one screen, `/`, over a full-bleed map. Top left floats the search card (logo pin, one
input, blue search button); it never unmounts, so typing survives every change below it, and
before hydration it is a plain GET form that the server splits into trade and place. Under it
sits the 408 px panel, collapsible to a tab; on a phone (below 760 px) the panel is a
three-height bottom sheet and the workspace switch moves under the search card. Top right: trade
chips (desktop only), the workspace switch, the runs drawer and settings.

The panel shows one of four things, all read from the URL so reload, back and forward restore it:

| URL | Panel |
| --- | --- |
| `/` | Your places: every place found so far in the viewport (`bbox` once the user moves the map) |
| `/?niche=&where=` or `&area=lat,lng,km` | the plan, its areas on the map, and Start run |
| `/?run=` | the run: header with four numbers (no website first, in red), filter pills (`f`), sort, the list |
| `&place=` | the place card over the list, which keeps its scroll; `j`/`k` step through the list |

A trade chip, or a trade typed with no place, plans the visible area as a circle when the view is
50 km or less across; wider, it asks to zoom in. A running search shows a dark progress card bottom
centre (top on a phone) with Cancel. A place card's Add to CRM puts the place in the CRM; once
there it reads In CRM and links to the lead's page. Rows select with a hover checkbox or `x`; the
selection gets a dark bulk bar at the panel's foot: add to the CRM, stage, export. Old `/plan` and
`/runs/{id}` links redirect into Find.

**The CRM** lives under `/crm` and has no map: a sidebar (Leads, Pipeline, Lists, Follow-ups,
Settings) beside the page. It holds only the places the user added.

| URL | Page |
| --- | --- |
| `/crm/leads` | the leads table: search, filters for status, list and trade (all in the URL), sort, select, bulk stage, export |
| `/crm/leads/{id}` | a lead's page: contact, why it's a lead, the stage stepper, note, follow-up, pitch, a small map, lists and activity |
| `/crm/pipeline` | the board, five stage columns; drag a card or press 1–5 |
| `/crm/lists`, `/crm/lists/{id}` | saved lists and their places, with export |
| `/crm/follow-ups` | overdue, today and the next seven days, each with Done |

## Keyboard

The app-wide map, from the spec. Shortcuts never fire while typing or inside a menu or dialog.
Settings can turn single-key shortcuts off (WCAG 2.1.4) while ⌘K and Esc stay on, and every
shortcut also has a visible control.

| Key | Action |
| --- | --- |
| `/` | focus the search |
| `⌘K` | command palette |
| `j` / `k` | next / previous place (the map follows) |
| `Enter` / `Esc` | open / close the place card |
| `1`–`5` | set the stage of the open or focused place, or the selection: New, Contacted, Meeting, Won, Lost |
| `s` | add the place to the CRM |
| `x` | select the place |
| `e` | export the selected places |
| `g m` / `g c` | go to Find / the CRM's leads |
| `g p` / `g l` / `g f` | go to the pipeline / lists / follow-ups |
| `?` | shortcuts help |
| `⌘Z` | undo the last change while its toast is up |

Inside components the WAI-ARIA patterns apply: arrows in radio groups, tabs, menus and the
calendar; Esc closes the innermost overlay; Tab moves between groups, not within them.

## Accessibility

- Every control has a role and a name; an icon-only button cannot be built without a label.
- One focus ring everywhere: a 2 px action-blue outline, offset 2 px (`focusRing` in
  `class-names.ts`).
- Focus returns to what opened a dialog, drawer, menu or popover, including dialogs opened from a
  shortcut (`useReturnFocus`).
- Text meets AA in both themes (table above); input outlines meet 3:1.
- Colour is never the only signal: presence has a word and a glyph, stages have words, the
  selected segment is also `aria-checked`, a pressed pill also shows a check.
- Under reduced motion nothing animates.
- The sheet works without dragging: tap or arrow keys on its handle.
