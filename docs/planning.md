# Planning a search

A plan turns what a person typed ("plombier", "Laval, QC") or drew on the map (a circle) into the
search terms and cities every query is built from: terms × cities, capped at `RUN_MAX_QUERIES`.
It is stored and priced before any search runs (D4).

```mermaid
flowchart LR
    request["POST /plans<br/>niche + region or area"] --> select{"service._plan"}
    select -- "DEMO_MODE=true" --> demo["recorded plan<br/>(demo mode, D1)"]
    select -- "PLANNER=llm<br/>or auto with LLM_API_KEY" --> llm["planner + critic agents<br/>planner.py"]
    select -- "PLANNER=deterministic<br/>or auto without a key" --> free["DeterministicPlanner<br/>deterministic_planner.py"]
    free --> resolve["gazetteer/resolve.py<br/>place → country, division, cities"]
    free --> trades["trades.py + trades.yaml<br/>trade → terms per language"]
    resolve --> pg[("Postgres<br/>gazetteer_* tables")]
    llm --> plan["SearchPlan<br/>capped, stored, priced"]
    free --> plan
    demo --> plan
```

A city the model leaves without coordinates gets the gazetteer's centre and search radius
(`locate_cities`) when the gazetteer knows exactly one city of that name in the plan's country and
region, so OpenStreetMap can search it; otherwise it stays unplaced and its queries ask to plan
again.

All three return the same `SearchPlan`, so runs, pricing, the MCP tools and the web app do not
know which planner made it. `/health` reports which one is on (`planner`).

## The free planner (D24, D25)

| Step | Source | Module |
| --- | --- | --- |
| Where: a typed place → country, division, the city and its neighbours; or an area → the country of the town nearest its centre and the largest town inside | GeoNames cities15000, countryInfo, admin1 codes, loaded into Postgres | `gazetteer/resolve.py`, `gazetteer/pg.py` |
| Languages: the country's first language with dictionary terms, or a curated pair for bilingual regions; at most 3 | GeoNames countryInfo, `REGION_LANGUAGES` | `deterministic_planner.py` |
| Terms: the trade's 1 to 3 terms in each language, the typed niche first when the dictionary does not know it exactly | `trades.yaml` (92 trades, 16 languages) | `trades.py` |
| Cities: GeoNames coordinates, a search radius from the population (3 to 25 km: the town's built-up disc, at least 3 km because OpenStreetMap maps few businesses per town, at most 25 km because the neighbours cover the rest), the region code local addresses use (QC, NSW, TX), the local script's name in Japanese and Arabic | GeoNames | `deterministic_planner.py` |

The rules it reads places by, and what they trade away, are in decision D25.

## The gazetteer

`siteless gazetteer load` downloads three files from https://download.geonames.org/export/dump/
(about 3 MB zipped), parses them strictly and replaces the `gazetteer_*` tables (migration 0009)
in one transaction, so a failed load keeps the previous data. It runs once: a loaded gazetteer
is kept unless `--force` is passed. Docker Compose runs it on first start in its own service,
which does not hold up the API. Loaded, it takes about 65 MB in Postgres: 34,000 cities and
335,000 name keys with a trigram index for misspelt names ("Montral").

GeoNames publishes no checksums and rebuilds its files daily, so a pinned hash would fail the
next day. Each file's SHA-256 is recorded in `gazetteer_sources`, the cities archive's CRC-32 is
checked as it is read, and every row must parse, or the load fails.

Place data: [GeoNames](https://www.geonames.org/), licensed under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

## Evals

Both planners are scored on the same 30 cases; see [evals.md](evals.md).
