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
| `auto` | empty | OpenStreetMap (demo mode if `LLM_API_KEY` is empty too) |
| `osm` | either | OpenStreetMap |
| `serper` | set | Serper; refused at startup without the key |

Demo mode is unchanged: with nothing configured, plans and runs replay recorded Serper
responses. Plans still need a planning model (`LLM_API_KEY`, which a local model such as
Ollama can serve for free) until the offline planner lands.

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
   ways and relations, at most 500 of them:

   ```
   [out:json][timeout:25];(nwr["craft"="plumber"](around:12000,45.570000,-73.690000););out center 500;
   ```

4. Each named element becomes a place: `osm:node/123` (or `way`, `relation`) is its stable id;
   the address comes from `addr:full` or the `addr:*` parts; the phone from `phone`,
   `contact:phone` or `contact:mobile` (the first of several); the trade from the business tags.
5. Web presence uses the same rules as Serper (D6) on the tagged links: `website`,
   `contact:website` and `url`, then `contact:facebook` and `contact:instagram` (a bare account
   name becomes a profile link). A link that looks like the business's own site wins; otherwise
   the first link decides.
6. Answers are cached in Postgres for 7 days (the same table as Serper's, keys starting with
   `overpass:`), so the other terms of the same trade in the same city send no second request.

Requests go out at most once a second with the User-Agent
`siteless/<version> (+https://github.com/Sbrvl/siteless)`. HTTP 429 and 502–504, network errors,
and answers whose `remark` reports a runtime error (a query that ran out of time or memory on a
busy server) are retried up to 4 times with growing waits; any other error fails that query
with a message that says what to change.

## The trade-off

OpenStreetMap lists fewer small businesses than Google, and has no ratings or reviews, so its
leads score lower and the reasons say "OpenStreetMap has no reviews". Its "no website" means
**no website tagged**, weaker evidence than a Google profile without one; the presence reason
says so ("No website is tagged in OpenStreetMap"). Check a lead before calling. Every place
records its source, and a business found by both sources is stored once: an OpenStreetMap
sighting never erases the reviews Google listed.

## Which Overpass instance

The default, `https://overpass.private.coffee/api/interpreter`, is a public instance whose
policy reads "Feel free to use our service in any project, there is no rate limit in place.
Please notify us in advance if you intend to use our service in a large scale project"
([OSM wiki, public instances](https://wiki.openstreetmap.org/wiki/Overpass_API#Public_Overpass_API_instances),
checked December 2026).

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
