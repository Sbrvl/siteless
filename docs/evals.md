# Planner evals

The planner turns a niche and a region ("plumber", "Montreal") into the search terms and cities
that every paid search is built from. A bad term costs money on every city it is crossed with,
and a missed term misses leads. Every pull request replays recorded model outputs for a fixed set
of cases through the planner code, so a change to the critic merge, the guards or the query cap
is scored before it merges. Prompt changes need a `--live` run; see Limitations.

## What is measured

The set is [`apps/api/evals/dataset.yaml`](../apps/api/evals/dataset.yaml): 30 cases. Twelve are
Canadian (Quebec, Ontario, Alberta, British Columbia, Manitoba and New Brunswick, given in English
and in French). Nine are elsewhere, at least one per inhabited continent: dentists in Lyon,
electricians in Manchester, bakeries in Mexico City, plumbers in Osaka, mechanics in Lagos, hair
salons in São Paulo, Klempner in Berlin, cafes in Melbourne and electricians in Barcelona
(Catalan and Spanish). Some niches are given in English for a place where people search in
another language ("plumber", "Osaka"), so the planner has to switch. Two test place names that
do not say their country alone: "Springfield" must be refused with a request for the country
(`refuses: true`, no other fields), and "Paris, Texas" must resolve to the US. Each other case
lists:

- `must_include`: concepts a good plan covers, each as a list of accepted substrings. "Drain
  cleaning" is covered by either `drain` or `debouch`.
- `must_exclude`: substrings that make a term off-target: chains ("Home Depot"), utilities
  ("Hydro-Québec") and neighbouring trades ("plumber" for a kitchen remodeler).
- `country`: the ISO 3166-1 alpha-2 code the region must resolve to.
- `languages`: BCP-47 codes of the languages a good plan searches in; each must appear.
- `optional_languages`: languages a plan may add without being wrong, such as French in
  Winnipeg.
- `province`: when set, the region code every planned city must carry. It is left out where
  local addresses do not use a standard code (France, Japan) or where the area spans two
  (Berlin and Brandenburg, Mexico City and the State of Mexico).
- `cities`: municipalities a good plan covers, as lists of accepted substrings.
- `category`: when set, the category the planner's English niche (`niche_en`) must map to, so
  "Klempner" still gets the plumber off-niche penalty.

Seven cases give an area on the map instead of a region (decision D22): a circle
`{lat, lng, radius_km}` like the one "Search this area" sends. They are a Lisbon district
(Alvalade, in Portuguese), a Tokyo ward (Setagaya, in Japanese), a Berlin district (Kreuzberg,
"Elektriker"), a Montreal suburb (Pointe-Claire, English and French), a rural Texas county seat
(Fredericksburg) and a coastal Australian town (Byron Bay), plus a point in the open Atlantic
that must be refused. For an area the plan has one city, the area itself with the request's
centre and radius, so `cities` lists the accepted names of the area and city recall checks that
the planner named it the way locals do. The other metrics and thresholds are the same.

Matching ignores case and accents. Metrics, computed on the final plan (after the critic and
the cap of 150 queries):

| Metric | Definition | Threshold |
| --- | --- | --- |
| Recall | share of `must_include` concepts covered by at least one term, averaged over cases | >= 0.8 |
| Off-target rate | share of terms containing a `must_exclude` substring, averaged over cases | <= 0.1 |
| Duplicate rate | share of terms repeating an earlier one up to case, accents, plurals and word order; worst case | = 0 |
| City recall | share of `cities` covered by at least one planned city, averaged over cases | >= 0.8 |
| Off-province rate | share of planned cities outside the case's `province`, where set; worst case | = 0 |
| Country accuracy | share of cases whose plan resolved to the case's `country` | = 1.0 |
| Language accuracy | share of cases using every `languages` entry and nothing outside `languages` and `optional_languages` | >= 0.9 |
| Category accuracy | share of cases whose `niche_en` maps to the case's `category`, where set | = 1.0 |

Why these: recall and city recall protect lead coverage; off-target, duplicate and off-province
rates protect the budget, because each term is multiplied by every city. A wrong country sends
every query and every phone number to the wrong place, so no miss is allowed. Language accuracy
allows about one miss in ten, because which second language a bilingual place deserves is a
judgement call. A case that yields no query at all fails the run by name, and so does a
`refuses` case that gets planned instead of refused.

## How to run

```sh
cd apps/api
uv run python evals/run_evals.py          # replay the recordings through the planner (what CI runs)
uv run python evals/run_evals.py --live   # ask your LLM for new recordings, then replay and score
```

Each recording in `evals/recorded/<case>.json` holds the two raw agent outputs: the planner's
`draft` (country, English niche, terms and cities) and the critic's `verdict` (kept and dropped terms). The offline run
feeds them to `plan_with_model` through a replaying model, so the same code path as a live run
builds the plan that gets scored.

`--live` reads `LLM_API_KEY`, `LLM_BASE_URL` and `LLM_MODEL` like the app does, asks the model
for every case first, and only then overwrites `evals/recorded/*.json`; if any case fails, the
recordings are left as they were. Review the diff before committing it. The script exits non-zero when a
threshold is missed.

In CI, the `evals` workflow replays the recordings on every pull request that touches `apps/api`.
Running it by hand (`workflow_dispatch`) re-plans with the `LLM_API_KEY` repository secret and
uploads the new recordings as an artifact.

## The deterministic planner

The free planner (decision D25) runs on two sets: the same 30 cases as the model (`dataset.yaml`)
and 17 held-out cases (`holdout.yaml`). No model is used: places come from the GeoNames gazetteer
and terms from the bundled trade dictionary. CI scores both on every pull request, offline and
without Postgres, on a GeoNames extract in
[`apps/api/evals/gazetteer/`](../apps/api/evals/gazetteer/). The extract holds the 1,360 cities,
and the countries and regions, that planning these cases reads from the full file.
`evals/extract_gazetteer.py` rebuilds it mechanically from a GeoNames download after a case is
added, so the extract gives the same plans as the full gazetteer.

```sh
cd apps/api
uv run python evals/run_evals.py --planner deterministic
uv run python evals/extract_gazetteer.py /path/to/geonames   # after adding a case
```

**Read the two sets differently.** The resolver's rules and constants (the 2x dominance, the
50 km rival distance, the city-state share, the neighbour core) were tuned on `dataset.yaml`, so
its scores are training scores. `holdout.yaml` was written after the rules were set and has
never been used to change them: a held-out miss is recorded, not fixed. The held-out scores are
the ones to expect on places nobody tuned for.

| Metric | Tuned set | Its floor | Held-out set | Its floor | Model planner's floor |
| --- | --- | --- | --- | --- | --- |
| Recall | 0.87 | >= 0.85 | 1.00 | >= 0.95 | >= 0.8 |
| Off-target rate | 0.00 | <= 0.05 | 0.00 | <= 0.05 | <= 0.1 |
| Duplicate rate (worst) | 0.00 | = 0 | 0.00 | = 0 | = 0 |
| City recall | 0.72 | >= 0.7 | 0.91 | >= 0.85 | >= 0.8 |
| Off-province rate (worst) | 0.00 | = 0 | 0.00 | = 0 | = 0 |
| Country, language, category accuracy | 1.00 | as the model | 1.00 | as the model | |

The held-out floors sit one missed case under its scores. The tuned set's floors only catch
regressions. Its city recall is below the model's floor, and the reasons are known:

- Its expected lists name places that lie in the core of the city's own search circle (Lévis for
  Québec, L'Hospitalet for Barcelona). The free planner leaves those out, because searching them
  repeats the city's search.
- It misses suburbs that GeoNames lists as districts or not at all (Fitzroy and Brunswick in
  Melbourne).
- An area over a town of fewer than 15,000 people (Fredericksburg, Byron Bay, Alvalade) is named
  "Near" the closest larger town. The search itself still covers the area, since an area plan
  searches around the circle, not by name.

The held-out recall of 1.00 is easier than the tuned set's, because each held-out case asks for
one or two concepts. Where recall falls short on the tuned set: specialities the dictionary does
not list ("panel beater" in Lagos, "escova progressiva" in São Paulo). The one held-out city
miss is Aarhus, which GeoNames names Århus.

Per case:

```text
tuned set (dataset.yaml)
case                             recall  off-target  duplicates  cities  off-province  country  languages  category
plumber-montreal                   1.00        0.00        0.00    1.00          0.00       ok         ok        ok
electricien-laval                  0.75        0.00        0.00    1.00          0.00       ok         ok        ok
solar-installer-toronto            1.00        0.00        0.00    1.00          0.00       ok         ok        ok
kitchen-remodeler-montreal         1.00        0.00        0.00    1.00          0.00       ok         ok        ok
deneigement-quebec                 1.00        0.00        0.00    0.50          0.00       ok         ok        ok
dentist-sherbrooke                 1.00        0.00        0.00    0.50          0.00       ok         ok        ok
roofer-calgary                     1.00        0.00        0.00    1.00          0.00       ok         ok        ok
landscaper-quebec-city             1.00        0.00        0.00    0.50          0.00       ok         ok        ok
hair-salon-vancouver               0.67        0.00        0.00    1.00          0.00       ok         ok        ok
couvreur-gatineau                  1.00        0.00        0.00    1.00          0.00       ok         ok        ok
auto-repair-winnipeg               0.67        0.00        0.00    1.00          0.00       ok         ok        ok
house-cleaning-moncton             1.00        0.00        0.00    1.00          0.00       ok         ok        ok
dentiste-lyon                      0.75        0.00        0.00    0.67          0.00       ok         ok        ok
electrician-manchester             0.75        0.00        0.00    0.67          0.00       ok         ok        ok
panaderia-ciudad-de-mexico         1.00        0.00        0.00    0.50          0.00       ok         ok        ok
plumber-osaka                      0.75        0.00        0.00    0.50          0.00       ok         ok        ok
mechanic-lagos                     0.50        0.00        0.00    0.50          0.00       ok         ok        ok
hair-salon-sao-paulo               0.50        0.00        0.00    1.00          0.00       ok         ok        ok
klempner-berlin                    0.75        0.00        0.00    1.00          0.00       ok         ok        ok
cafe-melbourne                     0.75        0.00        0.00    0.25          0.00       ok         ok        ok
electricista-barcelona             0.75        0.00        0.00    0.67          0.00       ok         ok        ok
roofer-paris-texas                 1.00        0.00        0.00    1.00          0.00       ok         ok        ok
canalizador-alvalade-lisbon        0.67        0.00        0.00    0.00          0.00       ok         ok        ok
hair-salon-setagaya-tokyo          1.00        0.00        0.00    1.00          0.00       ok         ok        ok
elektriker-kreuzberg-berlin        1.00        0.00        0.00    1.00          0.00       ok         ok        ok
plumber-pointe-claire              1.00        0.00        0.00    1.00          0.00       ok         ok        ok
roofer-fredericksburg-texas        1.00        0.00        0.00    0.00          0.00       ok         ok        ok
cafe-byron-bay                     1.00        0.00        0.00    0.00          0.00       ok         ok        ok
mean recall 0.87, mean city recall 0.72
held-out set (holdout.yaml)
case                             recall  off-target  duplicates  cities  off-province  country  languages  category
fontanero-zaragoza                 1.00        0.00        0.00    1.00          0.00       ok         ok        ok
electricien-bordeaux               1.00        0.00        0.00    1.00          0.00       ok         ok        ok
plumber-leeds                      1.00        0.00        0.00    1.00          0.00       ok         ok        ok
dentist-adelaide                   1.00        0.00        0.00    1.00          0.00       ok         ok        ok
hair-salon-austin                  1.00        0.00        0.00    1.00          0.00       ok         ok        ok
boulangerie-liege                  1.00        0.00        0.00    1.00          0.00       ok         ok        ok
idraulico-bologna                  1.00        0.00        0.00    1.00          0.00       ok         ok        ok
loodgieter-utrecht                 1.00        0.00        0.00    1.00          0.00       ok         ok        ok
hydraulik-krakow                   1.00        0.00        0.00    1.00          0.00       ok         ok        ok
rormokare-goteborg                 1.00        0.00        0.00    1.00          0.00       ok         ok        ok
elektriker-aarhus                  1.00        0.00        0.00    0.00          0.00       ok         ok        ok
maler-zurich                       1.00        0.00        0.00    1.00          0.00       ok         ok        ok
pintor-porto                       1.00        0.00        0.00    0.50          0.00       ok         ok        ok
mechanic-halifax                   1.00        0.00        0.00    1.00          0.00       ok         ok        ok
tesisatci-izmir                    1.00        0.00        0.00    1.00          0.00       ok         ok        ok
plumber-london-ontario             1.00        0.00        0.00    1.00          0.00       ok         ok        ok
electrician-victoria-bc            1.00        0.00        0.00    1.00          0.00       ok         ok        ok
mean recall 1.00, mean city recall 0.91
```

## Limitations

- **The committed recordings were written by hand**, to represent what a good planner and
  critic return, not captured from a model. The offline run therefore tests the planner code
  (critic merge, blank and duplicate guards, cap) against fixed model outputs; it cannot see a
  change to `PLANNER_INSTRUCTIONS` or `CRITIC_INSTRUCTIONS`. Run `--live` with your provider
  after a prompt change, and commit the result to make the recordings model-specific.
- Substring matching is crude: it cannot tell that "roof repair" and "réparation de toiture" are
  the same concept unless both are listed, and a `must_exclude` substring can hit an innocent
  word. Keep alternatives and exclusions specific.
- Thirty cases cannot cover every trade, country or language. Add a case when a real run
  shows a miss.
- The recordings outside English and French were written by hand without review by native
  speakers; a `--live` run is the better test of the planner's wording there.
- Live output varies between runs; a single live run near a threshold is noise, not a verdict.
- The trade dictionary is a curated starting point: its non-English terms were written and
  spot-checked, not reviewed by native speakers of all 16 languages.
