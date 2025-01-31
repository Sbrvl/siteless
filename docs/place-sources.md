# Place sources: OpenStreetMap (free) and Serper (paid)

siteless finds businesses through a **place source** (decision D24). Two implement the same
interface, `PlaceSource.search(PlaceSearch) -> SourceResult` in `apps/api/src/siteless/sources.py`:

| Source | Module | Costs | Finds |
| --- | --- | --- | --- |
| `osm` | `osm.py` | nothing | Businesses mapped in OpenStreetMap, through the Overpass API |
| `serper` | `serper.py` | 3 Serper credits a query | Google Maps listings, with ratings and reviews |

## Choosing one

`PLACE_SOURCE` picks it; the worker reads it once, in `runner.place_source`.

| `PLACE_SOURCE` | `SERPER_API_KEY` | Source |
| --- | --- | --- |
| `auto` (default) | set | Serper |
| `auto` | empty | OpenStreetMap |
| `osm` | either | OpenStreetMap |
| `serper` | set | Serper; refused at startup without the key |

With nothing configured, siteless searches OpenStreetMap and plans with the free planner
(docs/planning.md), so a fresh install finds real places with no keys. Demo mode replays recorded
Serper responses and recorded plans only when `DEMO_MODE=true`.

`GET /health` reports `place_source`. A plan's `estimate` and a run's `cost` carry `source` and a
`label`, which reads `free (OpenStreetMap)` for OpenStreetMap; the spend caps (`RUN_MAX_USD`)
apply only to Serper. Every lead carries `source`.

## How an OpenStreetMap search works

1. Each query is searched around a circle: the drawn or visible area for an area plan (D22),
   otherwise the centre and radius the planner gives its city (D18). A city stored without
   coordinates cannot be searched in OpenStreetMap; that query fails with "plan the search
   again".
2. The term's trade (`categories.py`) is looked up in `osm_tags.py`, a reviewed table of OSM
   tags per trade: plumber is `craft=plumber`, hair salon `shop=hairdresser`, restaurant
   `amenity=restaurant` or `amenity=fast_food`. A term with no trade of its own (a speciality
   such as "Rohrreinigung") uses the plan's trade. A trade the table does not know is matched
   by business name instead, among elements tagged as a business (`craft`, `shop`, `amenity`,
   `office`, `healthcare`, `leisure`); punctuation in the term matches any character, so a term
   can never change the query.
3. One Overpass QL query asks for nodes, ways and relations in the circle, with the centre of
   ways and relations, at most 500 of them. Overpass picks those 500 by id, not by distance, so
   a capped answer is logged (`overpass.capped`) and flagged `truncated` on the run's
   `query_done` event; search a smaller area to see the rest. Places are ordered nearest the
   centre first:

   ```
   [out:json][timeout:25];(nwr["craft"="plumber"](around:12000,45.570000,-73.690000););out center 500;
   ```

4. Each named element becomes a place. Its stable id, `node/123` (or `way/…`, `relation/…`),
   goes to the `osm_id` column, never to `place_id`, which holds only Google ids; leads expose
   `osm_url` (openstreetmap.org) beside Google's `maps_url`, and the CSV has `source` and
   `osm_id`;
   the address comes from `addr:full` or the `addr:*` parts; the phone from `phone`,
   `contact:phone` or `contact:mobile` (the first of several); the trade from the business tags.
5. Web presence uses the same rules as Serper (D6) on the tagged links: `website`,
   `contact:website` and `url`, then `contact:facebook` and `contact:instagram`. Those two only
   ever give a profile link: a bare account name (dots allowed, `joe.plumbing`) is prefixed with
   the network, and a link to another host is ignored. A link that looks like the business's own
   site wins; otherwise the first link decides.
6. Answers are cached in Postgres for 7 days (the same table as Serper's, keys starting with
   `overpass:`), so the other terms of the same trade in the same city send no second request.

Requests go out at most once a second with the User-Agent
`siteless/<version> (+https://github.com/Sbrvl/siteless)`. HTTP 429 and 502–504, network errors,
and runtime errors (reported either as a JSON `remark` or as an HTML error page with status 200)
move the query to the next instance in `OVERPASS_URL`; when every instance has failed, the round
is repeated up to 4 times with growing waits, honouring `Retry-After`. The instance that
answered is asked first from then on. Any other error (a refused query) fails that query at once
with a message that says what to change.

## The trade-off

OpenStreetMap lists fewer small businesses than Google, and has no ratings or reviews, so its
leads score lower and the reasons say "OpenStreetMap has no reviews". Its "no website" means
**no website tagged**, weaker evidence than a Google profile without one; the presence reason
says so ("No website is tagged in OpenStreetMap"). Check a lead before calling. A live check
(December 2026, plumbers within 3 km of central Lisbon) found 2 tagged `craft=plumber`, both
without a website tag.

Coverage depends on the trade and the place. Shop-front trades that mappers walk past
(restaurants, cafés, hair salons, bakeries, pharmacies) are mapped well in most European and
North American cities. Trades that work from a van or a home office (plumbers, electricians,
roofers, cleaners) are often missing, since there is no shop front to map, and towns are mapped
less than city centres. Expect a free run to find tens of places where Google Maps lists
hundreds, and fewer still for those trades.

What the free planner does about it: each planned city is searched over a circle of 3 to 25 km
(the town's built-up area, at least 3 km), up to 5 neighbouring towns are searched too, and a
trade without its own OSM tag is matched by business name. For a trade OpenStreetMap barely
covers where you work, add `SERPER_API_KEY`: the plan and the leads table stay the same.

## One business, both sources

A business found by both sources is stored once (`db/repo.py`, `sightings.py`):

- **Matching.** Ids first: Google's `place_id`/`cid`, or the `osm_id`. Then a shared phone in
  the same city; across sources the phone alone is not enough (a switchboard or a family of
  businesses shares one), so the names must also be similar (trigram similarity 0.5 or more)
  and, when both have a position, within about a kilometre. Then a similar name at the same
  address. Two different OSM elements, like two different Google ids, are never merged.
- **Merging.** The stored place keeps its facts; a sighting from the other source only fills
  what is empty (name, address, phone, position, types, the other id). Web presence is
  combined and never downgraded: a site either source shows makes it `has_site`, else a social
  page makes it `social_only`, so OpenStreetMap's "none tagged" never turns a Google site into
  a lead. Google's rating and reviews win. The lead is judged again on the merged facts, so the
  run's score matches what is stored. A place Google has seen reports `source: serper`.

## Which Overpass instances

`OVERPASS_URL` is a comma-separated list tried in order. The default lists the two public
instances with worldwide data whose policies allow use from any project
([OSM wiki, public instances](https://wiki.openstreetmap.org/wiki/Overpass_API#Public_Overpass_API_instances),
checked December 2026):

| Instance | Policy | Health on 19 Dec 2026 |
| --- | --- | --- |
| `https://overpass.private.coffee/api/interpreter` | "Feel free to use our service in any project, there is no rate limit in place. Please notify us in advance if you intend to use our service in a large scale project." | Broken: every query answered "runtime error: open64 … osm3s_osm_base" |
| `https://maps.vk.com/osm/tools/overpass/api/interpreter` | "Feel free to use our services in any project. There are currently no requests limitations." | Answering, with an occasional 504 |

Both see only the query: the trade's tags and a circle, no personal data. VK Maps is run by a
Russian company; remove it from the list if that matters to you. The other free instances on
the wiki cover one region only (Switzerland, Britain, Virginia, Colombia, Berlin, or one
continent per endpoint at ovp.dresel.systems); they make sense as the first entry for a user
who only searches there, never as a worldwide fallback, since an empty answer there looks like
"no businesses".

The best-known instance, `overpass-api.de`, is **not** the default: its operator (FOSSGIS) writes
that it is "for use by the OSM community only", that use in apps that only read OSM data is
"strongly discouraged", and that commercial use is against its policy in pretty much all cases.
Its manual sets broad limits of about 10,000 requests and 1 GB a day per user and answers
overload with HTTP 429 or 504
([Overpass manual, Commons](https://dev.overpass-api.de/overpass-doc/en/preface/commons.html)).

For regular or heavy use, run your own instance (the
[setup guide](https://dev.overpass-api.de/overpass-doc/en/more_info/setup.html); a regional
extract is enough for one country) and point `OVERPASS_URL` at its `/api/interpreter`.

OpenStreetMap data is © OpenStreetMap contributors, available under the
[Open Database Licence](https://www.openstreetmap.org/copyright); exports of OSM leads carry
that obligation.
