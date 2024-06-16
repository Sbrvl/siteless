# Planner evals

The planner turns a niche and a region ("plumber", "Montreal") into the search terms and cities
that every paid search is built from. A bad term costs money on every city it is crossed with,
and a missed term misses leads. Every pull request replays recorded model outputs for a fixed set
of cases through the planner code, so a change to the critic merge, the guards or the query cap
is scored before it merges. Prompt changes need a `--live` run; see Limitations.

## What is measured

The set is [`apps/api/evals/dataset.yaml`](../apps/api/evals/dataset.yaml): 12 niches across
Quebec, Ontario, Alberta, British Columbia, Manitoba and New Brunswick, given in English and in
French. Each case lists:

- `must_include`: concepts a good plan covers, each as a list of accepted substrings. "Drain
  cleaning" is covered by either `drain` or `debouch`.
- `must_exclude`: substrings that make a term off-target: chains ("Home Depot"), utilities
  ("Hydro-Québec") and neighbouring trades ("plumber" for a kitchen remodeler).
- `french`: whether the region is francophone or bilingual.
- `province`: the province code every planned city must carry.
- `cities`: municipalities a good plan covers, as lists of accepted substrings.

Matching ignores case and accents. Metrics, computed on the final plan (after the critic and
the cap of 150 queries):

| Metric | Definition | Threshold |
| --- | --- | --- |
| Recall | share of `must_include` concepts covered by at least one term, averaged over cases | >= 0.8 |
| Off-target rate | share of terms containing a `must_exclude` substring, averaged over cases | <= 0.1 |
| Duplicate rate | share of terms repeating an earlier one up to case, accents, plurals and word order; worst case | = 0 |
| City recall | share of `cities` covered by at least one planned city, averaged over cases | >= 0.8 |
| Off-province rate | share of planned cities outside the case's `province`; worst case | = 0 |
| French coverage | share of francophone cases whose plan has at least one French term | reported |

Why these: recall and city recall protect lead coverage; off-target, duplicate and off-province
rates protect the budget, because each term is multiplied by every city. A case that yields no
query at all fails the run by name. French coverage is reported rather than gated
because a few bilingual regions are judgement calls; a drop shows up in the table.

## How to run

```sh
cd apps/api
uv run python evals/run_evals.py          # replay the recordings through the planner (what CI runs)
uv run python evals/run_evals.py --live   # ask your LLM for new recordings, then replay and score
```

Each recording in `evals/recorded/<case>.json` holds the two raw agent outputs: the planner's
`draft` (terms and cities) and the critic's `verdict` (kept and dropped terms). The offline run
feeds them to `plan_with_model` through a replaying model, so the same code path as a live run
builds the plan that gets scored.

`--live` reads `LLM_API_KEY`, `LLM_BASE_URL` and `LLM_MODEL` like the app does, asks the model
for every case first, and only then overwrites `evals/recorded/*.json`; if any case fails, the
recordings are left as they were. Review the diff before committing it. The script exits non-zero when a
threshold is missed.

In CI, the `evals` workflow replays the recordings on every pull request that touches `apps/api`.
Running it by hand (`workflow_dispatch`) re-plans with the `LLM_API_KEY` repository secret and
uploads the new recordings as an artifact.

## Limitations

- **The committed recordings were written by hand**, to represent what a good planner and
  critic return, not captured from a model. The offline run therefore tests the planner code
  (critic merge, blank and duplicate guards, cap) against fixed model outputs; it cannot see a
  change to `PLANNER_INSTRUCTIONS` or `CRITIC_INSTRUCTIONS`. Run `--live` with your provider
  after a prompt change, and commit the result to make the recordings model-specific.
- Substring matching is crude: it cannot tell that "roof repair" and "réparation de toiture" are
  the same concept unless both are listed, and a `must_exclude` substring can hit an innocent
  word. Keep alternatives and exclusions specific.
- Twelve cases cannot cover every trade or province. Add a case when a real run shows a miss.
- Live output varies between runs; a single live run near a threshold is noise, not a verdict.
