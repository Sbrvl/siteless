# Research

Gathered with Firecrawl in December 2026. Every claim links to its source. Claims marked
VERIFY came only from secondary sources and are checked before the README states them.

## What changed the plan

- **Off-category junk is the top complaint** about existing tools (75 to 80% irrelevant results
  in one report). This is why the critic agent exists and why it is evaluated (decisions D4).
- **About 120 results per query is the ceiling**, so big cities come back thin. The planner
  splits a region into cities and a niche into sub-niches (D4).
- **Duplicates are common** (one user kept 30 of 287 rows). Place ID first, then trigram
  similarity on name and address (D7).
- **Cost surprises dominate bad reviews.** Estimate before every run and a hard cap (D9).
- **Social-only presence is real** (about 5% of listings in one 4,800-listing sample) and Google
  sometimes returns redirect URLs in the website field. Three presence labels with reasons (D6).
- **"New since last run" exists only in paid tools.** It is an open gap in open source (D9).
- **The closest open-source project** (PresenceZero) already ships website detection with
  reasons and a score; gosom/google-maps-scraper (8.8k stars) already has an MCP server. siteless
  differentiates on the agentic planner with evals, explained leads, diffing and budget control.
- **Legal:** CASL requires consent for commercial email, and conspicuous publication of an
  address is a narrow implied consent; business-only calls are exempt from the national
  Do Not Call list but not from telemarketing rules. The tool never sends messages.
- **Design:** warm neutrals with a single terracotta accent, Geist with Instrument Serif for
  display, 150 to 250 ms ease-out motion, a three-part search pill, and a plan preview that
  shows the AI's work before anything is spent.

## 1. Comparable products and what users say

Researched 2026-12-19 with Firecrawl (search, scrape, GitHub and Reddit providers). Star counts are live GitHub API values from that date. Prices are as each vendor's page showed them on that date. Bracketed numbers point to the sources list at the bottom.

### TL;DR for siteless

- **Name collision:** `github.com/neeeljohn/siteless` exists. It was created 2026-12-07, has 0 stars and only a README, and uses the tagline "Find local businesses without a website. Track every call." [1]. That is the same pitch as ours. Check the name before renaming.
- **The niche is crowded but shallow.** At least 6 small OSS "no website" finders appeared in 2026, all with 0–3 stars [2–7]. The one serious OSS player, gosom (8.8k stars), is a general scraper with an MCP server, not a lead-qualification tool [8].
- **Table stakes in 2026:** a 0–100 lead score, dead/parked/social-only website detection, CSV/JSON export, and a self-hosted Docker setup. PresenceZero already ships all of them (MIT, Next.js, SQLite) [2].
- **Biggest user pains:** results drifting off-category ("solar installer" returns Walmart), the ~120-results-per-query cap, duplicates, surprise billing, and low email hit rates of 10–15% [9–13].
- **Our clearest edge:** LLM query expansion that beats the 120 cap with less junk, plus a critic that filters off-category results. Neither feature exists in any OSS tool we found. Re-run diffing for NEW businesses and an MCP server built for lead qualification are also open. gosom's MCP returns raw listings only.

### 1. Open-source landscape

| Project | Stars | Stack / license | What it does | Notable |
|---|---|---|---|---|
| gosom/google-maps-scraper [8][14] | 8,841 (1,416 forks, pushed 2026-12-04) | Go, MIT | Browser scraper with CLI, Web UI, REST API, **stdio MCP server** and Claude/Codex agent skill. Grid search around the city centre. Optional email crawl of the listed site. Self-hosted "SaaS edition" with users, API keys and workers. | Needs proxies at scale. Sponsors are proxy vendors. Has no "no website" scoring. |
| omkarcloud/google-maps-scraper [14] | 4,059 | MIT (funnel to a hosted plan with 200 free searches/mo) | 50+ fields, emails, socials, enrichment | A scraping review says a country-wide run takes 10–12 days [15]. |
| conor-is-my-name/google-maps-scraper [14] | 333 | Python/FastAPI, MIT | Scraper behind an HTTP API | Last pushed 2026-04. |
| its-tahir/presence-zero [2] | 0 (created 2026-07) | Next.js 16 + TS + SQLite/libSQL (Turso), MIT | **Closest analogue.** Sources: OSM (no key), Google Places, Apify, CSV. Labels each site `none/dead/parked/alive` with a reason. Checks matching-domain availability over RDAP. 0–100 weighted score with a per-lead breakdown. Suggests an outreach angle. Live demo, Vercel deploy, CI. | No auth ("keep URL private"). Lead finder only: no outreach, no CRM. Publishes a dated competitor comparison page [16]. |
| supp5science-eng/lead_finder [3] | 0 | Python CLI, Places API (New), no license | Sweeps every municipality of a city, dedupes, classifies sites as none / social-only / dead / free subdomain / no HTTPS, and outputs a ranked CSV. | Real run in Belgrade: 2,394 unique businesses, of which 751 had no site. |
| Erdemina/local-lead-finder [4] | 0 | Next.js + Prisma, MIT | OSM/Overpass search, site health checks, optional LLM scoring, pipeline stages, Excel round-trip, generated demo sites | |
| geethikaisuru/business-website-classifier (NSBF) [5] | 3 | Python + Streamlit + Gemini | Places API, with Gemini used to decide whether a business really has no website | Stale since 2025-05. |
| roshtarg-cpu/no-website-business-leads [6], josephlukelezcano/LeadFinder [7] | 0 | Python; Cloudflare Workers | No-website search with a lead score; Cloudflare app with an SSRF guard and rate limits | |
| Mahanaicoach/google-maps-scraper-kit [15] | n/a | Wraps gosom in Docker and adds a Claude skill | "Scrape coffee shops in Austin" typed in Claude Code | Scrap.io's review calls agent wrappers "the 2026 innovation… a better steering wheel" [15]. |

**Takeaway:** the OSS bar is "PresenceZero-level", not "script-level". gosom owns "MCP + Maps scraping", so siteless's MCP server has to differ by working at a higher level: qualified, scored, deduped leads and diffs, not raw places.

### 2. Commercial landscape

| Product | Model / price | Distinctive features |
|---|---|---|
| Outscraper [17] | Pay as you go: first 500 places free, then $3/1k, then $1/1k at volume. Same pricing for email/contact enrichment per domain. | "Only without website" filter (higher tiers [16]). CSV/Excel/Parquet/JSON. Make/n8n/Zapier/Sheets integrations [12]. |
| Apify `compass/crawler-google-places` [18] | From $1.50/1k places. One analysis reports $4/1k at the standard pay-per-event rate since Aug 2026 [19]. Add-ons are billed per event. | Huge field set, scheduling, API. Impressum (DE/AT/CH) owner extraction. Social profile enrichment. Many cheaper clones exist ($0.25–$1/1k) [20]. |
| Apify niche actors [21] | Per result (e.g. "Unclaimed Leads" from $0.76/1k) | Dedicated **no-website** and **unclaimed-GBP** scrapers, each with a 0–100 score. **"Incremental mode tracks new and changed leads across scheduled runs."** "Soon-to-open businesses" actor. |
| Scrap.io [15][22] | $49/$99/$199/$499 per month for 10k–100k export credits. 7-day trial. | Pre-indexed database (claims 225M places), so no 120 cap. Polygon/radius search. Filters before export (website presence, rating, reviews, "opened in last 6 months"). Classified, verified emails. |
| Leads Sniper [23] | One-time $149 per tool (lifetime), "no refund after purchase" | Desktop/extension scraper. "Unlimited leads". Also scrapes Google Search, Yellow Pages and domain emails. |
| D7 Lead Finder [24] | Low-cost subscription with a free tier (credit details not verified) | Keyword + city search, multi-format export. Popular with beginners. |
| Webleadr [16][25] | Credit packs from $14 per 50 | **Detects social/booking-page-only "websites"**. A–F website health grade (speed, SSL, headers, SEO). AI-vision design score 1–10. AI-written outreach and call scripts. CSV/Excel/PDF/JSON. |
| Grape Leads, Webless Leads, B2BLeadFinder, Thyonix [16] | Credit packs, or subscriptions from $14.99/mo (B2BLeadFinder) and £9/mo (Thyonix) | "Without website" filter, webhook export (Grape). Built-in CRM (B2BLeadFinder). AI demo sites plus email/WhatsApp campaigns (Thyonix). |
| PhantomBuster [23] | Subscription | General automation with a Maps export "phantom". Positioned against Leads Sniper on price. |

**Useful base rate:** Webleadr checked 4,800 Maps listings. 20% had no website, **5.1% had only a social or booking page**, and 9% of existing sites were broken, insecure or not mobile-friendly [25]. So roughly 1 in 5 "has a website" leads is still a real prospect.

**Serper (our data source) [26][27]:** $50 buys 50k credits ($1.00/1k), dropping to $0.30/1k at the $3,750 pack, with 50–300 QPS. 2,500 free queries. **Credits expire after 6 months.** A third-party source says a Maps search costs 3 credits per page [27]. We need to confirm this, because it triples our cost estimates.

### 3. What users praise and complain about

### Praise
- Speed and ease: "I was able to generate a list of 500 leads within minutes" (Outscraper) [12].
- Fast fixes when Google changes: "super quick to update its scripts when a source changes its HTML structure" [28].
- Export to Google Sheets and automation platforms [28][12].
- Demand is real: "As a web designer, a tool like this would be so helpful!" (reply to a no-website scraper post) [29].

### Complaints (each one maps to a design requirement)
- **Off-category junk.** "searching for 'solar installer'… and getting Wallmart as results" [10]. "75–80% were totally off" (Apify) [10]. A user asked for kitchen and bath remodelers and got "plumbers, carpet…" [12]. The cause, per a reply: browser scrapers scroll into "lookalike" places [10]. → *LLM critic / category verification.*
- **120-result cap and partial big-city results.** "I'd been running one search per city and wondering why the biggest ones came back so thin!" [9]. Asking for 1,800 returns 200–500 [12]. The fix users discover is zip-code or grid splitting [9][13]. → *Planner expands by sub-area and synonym.*
- **Duplicates.** "of 287 results… only 30 were unique and useable" (Outscraper) [12]. gosom issue #48 asked for "do not scrape duplicates" (now shipped) [30]. Apify: "duplicate results if you run the same query multiple times" [31]. A review recommends deduping on Place ID [19]. → *Dedupe on place ID plus fuzzy name/phone/address.*
- **Cost surprises.** "They stated to not charge anything before the limits… then proceeded to add multiple additional services" [12]. Another user found pay-as-you-go billing after the starting credits ran out to be "unexpected" [12]. "The meter never tapers" (Apify) [19]. A thread titled "costing us $35/1k results" [32]. → *Show a cost estimate before every run, set a hard budget cap, and show a credit ledger.*
- **Email quality.** "Maybe 10 to 15 percent of records come back with one, and a lot of those are info@ addresses nobody reads" [9]. Only about 30% of listings have a website at all [15]. → *For no-website leads, the phone is the primary channel. Email is best-effort only.*
- **Facebook-only businesses.** "How do you handle restaurants that only have a Facebook page?" [9]. Social-only presence is about 5% of listings [25]. Webleadr warns that "social links are auto-detected and may not always match the exact business" [25].
- **Dirty website field.** Google returned `/url?q=` redirect URLs in the website field, which broke both "has website" logic and email crawling (gosom #189, #193, #235) [30]. → *Normalise URLs before classifying.*
- **Blocks and breakage (scrapers only).** CAPTCHAs, IP bans and DOM changes [15]. gosom's own docs say "Proxies can help, but they are not a guarantee" [30]. Using Serper's API avoids this whole class of problem, and the README should say so.
- **Workflow gap.** "Everything out there just dumps a CSV and disappears" [33]. Agencies tell of "copy and paste the results into their lead generation tools" and say n8n/Make workflows are a "maintenance… nightmare" [34].
- **Legal / ToS anxiety.** "Google's terms of service pretty clearly don't love scraping" [35]. One user says AI assistants now push back with Google's T&C [36]. → *Use an API-based source and add an ethics section.*
- **AI agents as the new interface.** Several replies say to "use an ai agent (claude or codex) with the google places api or dataforseo" [34][36]. This supports the MCP server.

### 4. Feature gaps an ambitious OSS tool could fill

Ranked by value to web designers and how rare each is today:

1. **Accurate web-presence taxonomy, not a boolean.** Classes: `none`, `social_only` (FB/IG/TikTok/Linktree), `booking_or_marketplace` (Yelp, Booksy, Fresha, Wix-free subdomain), `dead`, `parked`, `insecure/no-https`, `alive`. Each label carries a reason string. Partial versions exist in PresenceZero, lead_finder and Webleadr [2][3][25]. Nobody combines all of them with Serper-sourced data.
2. **Planner + critic query expansion.** Expand niche synonyms × sub-areas to beat the 120 cap. Then have a critic drop off-category results before they cost enrichment credits. This addresses the #1 complaint [10][12], and no OSS tool does it.
3. **Re-run diffing / "new since last run".** Saved searches on a schedule that alert on newly listed businesses and on businesses that lost their site. Only paid Apify actors offer this ("incremental mode") [21], and Scrap.io offers "opened in last 6 months" [22]. New businesses are the warmest no-website leads.
4. **Transparent cost control.** A credit estimate before each run, a per-run budget cap, and a ledger. This directly answers the billing complaints [12][19][32].
5. **Explainable lead score.** A 0–100 score with a breakdown (presence class, review count and recency, rating, phone present, claimed/unclaimed GBP, domain availability via RDAP). PresenceZero sets the bar here [2].
6. **Dedupe across runs and queries.** Use place ID (cid) first, then a fuzzy match on name + phone + address. Show the duplicate count in the UI as a trust signal [12][19].
7. **Higher-level MCP tools.** For example `find_leads(niche, region, budget)`, `diff_since(search_id)`, `explain_lead(id)`, `export(format)`. gosom's MCP returns raw places [8]. Agent use is rising [15][34].
8. **CRM-ready exports.** CSV/JSON, plus HubSpot/Pipedream/Notion-friendly column mappings, plus a webhook. Grape Leads has webhooks and Outscraper has Zapier/Make [16][12]. A lightweight status field (new / contacted / won) is optional.
9. **Domain-availability hint.** Checking the exact-match domain is cheap, needs no key (RDAP), and gives a concrete pitch ("smithplumbing.com is free") [2].
10. **Out of scope, on purpose.** Bulk email or spam sequences, and owner-email scraping. PresenceZero makes "no bulk email, by design" a selling point [2], and it keeps the ethics story clean.

### Sources

1. https://github.com/neeeljohn/siteless
2. https://github.com/its-tahir/presence-zero
3. https://github.com/supp5science-eng/lead_finder
4. https://github.com/Erdemina/local-lead-finder
5. https://github.com/geethikaisuru/business-website-classifier
6. https://github.com/roshtarg-cpu/no-website-business-leads
7. https://github.com/josephlukelezcano/LeadFinder
8. https://github.com/gosom/google-maps-scraper
9. https://www.reddit.com/r/Data_Enrichment/comments/1yftvd4/best_google_maps_scraper_for_leads_or_is_there/
10. https://www.reddit.com/r/LeadGeneration/comments/1khzc1v/anyone_here_scraping_google_maps_for_leads_and/
11. https://www.reddit.com/r/Freelancers/comments/1sxd22x/best_way_to_find_clients_that_dont_have_a_website/
12. https://www.trustpilot.com/review/outscraper.com?stars=1&stars=2
13. https://www.reddit.com/r/ScrapingPlaybook/comments/1y54rtv/how_to_scrape_google_maps_for_local_business_leads/
14. GitHub API repo records (via Firecrawl github-com provider) for gosom, omkarcloud and conor-is-my-name: https://github.com/omkarcloud/google-maps-scraper , https://github.com/conor-is-my-name/google-maps-scraper
15. https://scrap.io/google-maps-scraper-github-open-source-guide (a vendor's own review of competitors, so it is biased toward Scrap.io)
16. https://presencezero.its-tahir.com/alternatives (dated 2026-10-21, also a vendor comparison)
17. https://outscraper.com/pricing/
18. https://apify.com/compass/crawler-google-places
19. https://www.leadscrape.com/apify-google-maps-scraper-vs-lead-scrape.html (a competitor's review, so biased)
20. https://apify.com/vortex_data/google-maps , https://apify.com/microworlds/crawler-google-places
21. https://apify.com/blackfalcondata/google-maps-no-website-leads-scraper , https://apify.com/xmiso_scrapers/businesses-without-websites-leads-scraper-google-maps
22. https://scrap.io/pricing , https://scrap.io/g-maps-extractor-vs-scrap-io
23. https://www.leads-sniper.com/products/google-maps-scraper , https://www.leads-sniper.com/blog/leads-sniper-vs-phantombuster
24. https://d7leadfinder.com/ , https://www.mapsleads.co/blog/d7-lead-finder-review-2026
25. https://webleadr.com/
26. https://serper.dev/
27. https://apiserpent.com/blog/serper-pricing-credits-explained (third party, so verify the Maps credit cost with Serper)
28. https://www.trustpilot.com/review/outscraper.com
29. https://www.reddit.com/r/Freelancers/comments/1umfzdq/i_built_a_scraper_that_finds_local_businesses/
30. https://github.com/gosom/google-maps-scraper/issues/48 , /issues/189 , /issues/193 , /issues/235 , https://github.com/gosom/google-maps-scraper/blob/1a83deeb304fb83afe33057e4f9c60b5a9134ee3/docs/proxies.md
31. https://apify.com/compass/google-maps-extractor/issues/duplicates-UAsQl0wazGya16BOh
32. https://www.reddit.com/r/apify/comments/1vo81i0/title_google_maps_reviews_scraping_is_costing_us/
33. https://www.reddit.com/r/b2b_sales/comments/1tmyw0m/built_a_free_google_maps_lead_scraper_after/
34. https://www.reddit.com/r/localseo/comments/1uuxz56/anyone_else_still_manually_scraping_google_maps/
35. https://www.reddit.com/r/Data_Enrichment/comments/1yftv40/is_scraping_google_maps_for_leads_legal_and_is/
36. https://www.reddit.com/r/CRM/comments/1up9ia6/best_google_maps_scraping_tools_for_local/

## 2. Docs, legal and costs

Researched 2026-12-19 with Firecrawl. Not legal advice. Every claim links its source. Items marked VERIFY came from secondary sources only.

---

### 1. README and docs patterns

### What the best READMEs do (observed)

| Repo | Hero | Visual | Badges | Quickstart | Notable sections |
|---|---|---|---|---|---|
| [Langfuse](https://raw.githubusercontent.com/langfuse/langfuse/main/README.md) | Full-width banner, then "Cloud · Self-Host · Demo" link row | Banner + feature GIFs | Many (license, YC, docker pulls, pypi/npm dl, discord, commits, issues closed) | Has "Agentic installation (recommended)" *and* "Manual installation" | Deploy, Integrations, Support, Security & Privacy, **Telemetry** |
| [Infisical](https://raw.githubusercontent.com/Infisical/infisical/main/README.md) | Logo (light/dark `<picture>`) + one bold sentence | One full-width product screenshot right after badges | 4: license, release, downloads, forum | **One line**: `git clone ... && cp .env.example .env && docker compose -f docker-compose.prod.yml up` | Features grouped by product area, each bullet links to docs; "Open-source vs. paid"; Security (do not file public issues) |
| [Plausible](https://raw.githubusercontent.com/plausible/analytics/master/README.md) | Icon + "Live Demo / Open Source / Docs / Contributing" | Screenshot | None to few | Points to self-host docs | **"Why Plausible?"** and an honest cost section ("Why is Plausible Analytics Cloud not free...?"), Feedback & Roadmap, License & Trademarks |
| [uv](https://raw.githubusercontent.com/astral-sh/uv/main/README.md) | `# uv`, 3 small badges, one sentence: "An extremely fast Python package and project manager, written in Rust." | **Benchmark chart** (light/dark) with italic caption | 3: PyPI version, Python versions, Discord | Two commands | Highlights (bullets linking to anchors), each Feature shows a real terminal transcript (`$ cmd` + output); FAQ; Acknowledgements |
| [Dub](https://raw.githubusercontent.com/dubinc/dub/main/README.md) | Hero image link, h3 name, one-line tagline, anchor nav (Introduction · Tech Stack · Self-hosting · Contributing) | Hero image | 3 (X, HN, license) | Links to self-host guide | **Tech Stack as "– role" list**, Recommended Versions table, **Common Local Development Issues**, dev seed script |
| [Twenty](https://raw.githubusercontent.com/twentyhq/twenty/main/README.md) | Logo + "The #1 Open-Source CRM" + icon link row incl. Roadmap | Light/dark cover; 2x3 feature image grid | None | Cloud / Build an app / Self-hosting | "Why Twenty", Stack, links to agent skills for Claude Code/Cursor |
| [Firecrawl](https://raw.githubusercontent.com/firecrawl/firecrawl/main/README.md) | Logo + license/downloads/contributors badges | Code-first | Several | Per-feature code samples | "Connect your AI agent", **"What runs where"** (cloud vs local), Self-hosting, Contributors |

Takeaways:
- Hero = logo/name + **one concrete sentence** that says what and for whom ([uv](https://raw.githubusercontent.com/astral-sh/uv/main/README.md), [Infisical](https://raw.githubusercontent.com/Infisical/infisical/main/README.md)).
- Visual proof goes **immediately after the hero**, before any prose (uv chart, Infisical screenshot, Twenty cover). Use `<picture>` with light/dark sources ([uv](https://raw.githubusercontent.com/astral-sh/uv/main/README.md), [Twenty](https://raw.githubusercontent.com/twentyhq/twenty/main/README.md)).
- Tasteful badge sets are 3-4 and factual: CI status, license, latest release, language version ([uv](https://raw.githubusercontent.com/astral-sh/uv/main/README.md), [Infisical](https://raw.githubusercontent.com/Infisical/infisical/main/README.md)). Langfuse's 10+ badge wall is the counter-example for a solo repo; skip vanity (followers, HN, YC).
- Quickstart: Infisical proves a single copy-paste Docker line is enough when `.env.example` exists.
- Honest "why" and cost sections build trust ([Plausible](https://raw.githubusercontent.com/plausible/analytics/master/README.md)).
- Dub's "Common Local Development Issues" and recommended-versions table cut issue noise ([Dub](https://raw.githubusercontent.com/dubinc/dub/main/README.md)).

### Recommended README outline for siteless

1. Logo/name (light/dark) + one line: "Find local businesses that have no website. Self-hosted, API-based, LLM-planned."
2. 3-4 badges: CI, license, Python version, latest release.
3. Hero GIF/screenshot of the Next.js UI (map + leads table), with italic caption.
4. Link row: Quickstart · How it works · MCP · Docs · Ethics.
5. **Why siteless** (3 bullets: no scraping, LLM query planning finds long-tail categories, you own the data in Postgres).
6. **Quickstart** (≤ 5 lines): clone, `cp .env.example .env` (SERPER_API_KEY, OPENAI_API_KEY), `docker compose up`, open localhost.
7. **How it works**: Mermaid flowchart (Planner LLM → query grid → Serper Maps → dedupe/normalize → website check → critic LLM → Postgres → UI/CSV/MCP) + 4-line prose.
8. **What a run costs**: table (see section 3).
9. **Use it from Claude / Cursor (MCP)**: per-client collapsible blocks + tool table.
10. **Configuration**: env var table (name, required, default, description).
11. **Ethics and legal** (section 2 draft below).
12. Architecture & decisions → link `docs/architecture.md`, `docs/decisions.md`.
13. Development: test/lint commands, recommended versions, common issues.
14. Roadmap (short checklist or link to GitHub project), Contributing, Security, License.

### 5 patterns to steal

1. **One-line Docker quickstart** from Infisical: `git clone ... && cp .env.example .env && docker compose up` ([source](https://raw.githubusercontent.com/Infisical/infisical/main/README.md)).
2. **Captioned proof visual** from uv: chart/GIF right under the tagline with an italic caption saying exactly what it shows ([source](https://raw.githubusercontent.com/astral-sh/uv/main/README.md)). For siteless: "Leads without a website found in one run for 'plumbers in Halifax, NS'".
3. **Terminal transcripts, not just commands** from uv: show `$ siteless run ...` and its real output ([source](https://raw.githubusercontent.com/astral-sh/uv/main/README.md)).
4. **Per-client collapsible MCP install blocks + grouped tool list** from Playwright MCP: one `<details>` per client (Claude Code, Claude Desktop, Cursor, VS Code...), then `<details>` tool groups ([source](https://raw.githubusercontent.com/microsoft/playwright-mcp/main/README.md)).
5. **Honest "what it costs / what runs where"** from Plausible and Firecrawl: say plainly which parts call paid APIs and what they cost ([Plausible](https://raw.githubusercontent.com/plausible/analytics/master/README.md), [Firecrawl](https://raw.githubusercontent.com/firecrawl/firecrawl/main/README.md)).
Bonus: Langfuse's "Agentic installation" section (let a coding agent install it) and Twenty's links to agent skills fit an MCP-first tool ([Langfuse](https://raw.githubusercontent.com/langfuse/langfuse/main/README.md), [Twenty](https://raw.githubusercontent.com/twentyhq/twenty/main/README.md)).

### Supporting docs

- **docs/architecture.md + ADRs**: an ADR "captures a single AD and its rationale; the collection ... constitute its decision log" ([adr.github.io](https://adr.github.io/)). Use short ADR entries (Context / Decision / Consequences / Alternatives considered) in `docs/decisions.md`; architecture.md holds the Mermaid diagram, data model, and links to each ADR. Good ADR candidates: Serper vs scraping; Postgres vs SQLite; OpenAI-compatible provider abstraction; MCP stdio vs HTTP.
- **SECURITY.md**: GitHub surfaces it under the Security tab; it should say how to report vulnerabilities and which versions are supported ([GitHub Docs](https://docs.github.com/en/code-security/getting-started/adding-a-security-policy-to-your-repository)). Infisical's README pattern: "do not file GitHub issues ... report privately" and link SECURITY.md ([source](https://raw.githubusercontent.com/Infisical/infisical/main/README.md)). For siteless: enable GitHub private vulnerability reporting, list supported version (latest), note that API keys live only in `.env`, and the MCP server is local stdio by default.
- **CONTRIBUTING.md**: Dub's model (open issue → local dev guide → PR) plus recommended versions and a common-issues list ([source](https://raw.githubusercontent.com/dubinc/dub/main/README.md)). Add: how to run tests/evals without spending API credits (recorded fixtures).
- **MCP server docs**: Playwright MCP shows a standard JSON block, then per-client `<details>` for ~20 clients, then a configuration/flags section, Security, and tools grouped by capability with opt-in flags ([source](https://raw.githubusercontent.com/microsoft/playwright-mcp/main/README.md)). Claude Code syntax: `claude mcp add [options] <name> -- <command> [args...]`, `--env KEY=value` for secrets, `--scope project` to share via `.mcp.json`; the `mcpServers` JSON block converts with `claude mcp add-json` ([Claude Code docs](https://code.claude.com/docs/en/mcp)). Example for siteless:
  ```bash
  claude mcp add --env SERPER_API_KEY=... --env OPENAI_API_KEY=... --transport stdio siteless -- uvx siteless mcp
  ```
  Claude Desktop and Cursor take the same `{"mcpServers": {"siteless": {"command": ..., "args": [...], "env": {...}}}}` shape ([Claude Code docs](https://code.claude.com/docs/en/mcp), [Playwright MCP](https://raw.githubusercontent.com/microsoft/playwright-mcp/main/README.md)).

---

### 2. Legal and ethics

### Canada: CASL (email, SMS, other electronic messages)
- CASL applies to a **commercial electronic message (CEM)** sent to an **electronic address**; a CEM is one where a purpose is to encourage participation in commercial activity (content, links and contact info are examined) ([CRTC FAQ](https://crtc.gc.ca/eng/com500/faq500.htm)).
- Three requirements: (1) consent, (2) identification information, (3) an unsubscribe mechanism ([CRTC FAQ](https://crtc.gc.ca/eng/com500/faq500.htm)). Applies to CEMs sent into Canada from abroad, and to SMS ([CRTC FAQ](https://crtc.gc.ca/eng/com500/faq500.htm)).
- **Conspicuous publication** (implied consent) requires all three: the recipient published or *caused to be published* the address; no statement refusing unsolicited CEMs accompanies it; and the message is relevant to the recipient's business role. The CRTC calls this a "higher standard than the simple public availability" of an address, and says if "a third party were to reproduce this address or sell a list of such addresses on its own initiative, this would not create implied consent on its own" ([CRTC FAQ](https://crtc.gc.ca/eng/com500/faq500.htm)). Statute: [CASL s.10(9)](https://laws-lois.justice.gc.ca/eng/acts/e-1.6/FullText.html).
- Express vs implied: implied consent also arises from existing business relationships (time-limited, e.g. two years after a purchase); the sender has to prove consent, so keep records ([CRTC FAQ](https://crtc.gc.ca/eng/com500/faq500.htm), [CRTC 2012-548](https://crtc.gc.ca/eng/archive/2012/2012-548.htm)).
- B2B exemption covers messages between organizations that **already have a relationship**, so it does not cover cold outreach ([CRTC FAQ](https://crtc.gc.ca/eng/com500/faq500.htm), [SOR/2013-221](https://laws-lois.justice.gc.ca/eng/regulations/SOR-2013-221/FullText.html)).
- Identification: name everyone on whose behalf the message is sent (a link to a page is OK if body space is impractical); unsubscribe must work for at least 60 days and be honoured within 10 business days. Penalties up to $1M (individual) / $10M (business) per violation ([CRTC FAQ](https://crtc.gc.ca/eng/com500/faq500.htm)).
- Relevance to siteless: a business without a website often lists only a phone number. Where an email appears on a Google Business Profile, the business arguably "caused" its publication, but siteless re-displaying it does not by itself create consent. The user decides per message.

### Canada: phone (CRTC Unsolicited Telecommunications Rules, National DNCL)
- CASL does **not** cover voice calls to phone numbers; those fall under the CRTC Unsolicited Telecommunications Rules ([CRTC FAQ](https://crtc.gc.ca/eng/com500/faq500.htm)).
- "Companies who only make telemarketing calls and send faxes to businesses" are exempt from the National DNCL rules, but **all telemarketers must still register** with the DNCL operator, keep an internal do-not-call list (add requests within 14 days), identify themselves, display a callback number, and call only 9:00-21:30 weekdays and 10:00-18:00 weekends. Penalties up to $1,500 (individual) / $15,000 (corporation) per violation ([CRTC telemarketing rules](https://crtc.gc.ca/eng/phone/telemarketing/reg.htm)). Sole proprietors whose business line is also a personal cell are a grey area. Scrub against the DNCL when unsure.

### United States: CAN-SPAM
- "The law makes no exception for business-to-business email." Requirements include no misleading headers or subject lines, identifying the message as an ad, a valid physical postal address, a clear opt-out honoured within 10 business days (mechanism live for 30 days), and liability that cannot be contracted away. Penalties up to $53,088 per email ([FTC guide](https://www.ftc.gov/business-guidance/resources/can-spam-act-compliance-guide-business)). CAN-SPAM is opt-out, so it does not require prior consent.

### EU / UK: GDPR (brief)
- Data about sole traders and named individuals is personal data. Recital 47: direct marketing "may be regarded as carried out for a legitimate interest", but only after a balancing test that weighs the person's reasonable expectations ([GDPR Recital 47](https://gdpr-info.eu/recitals/no-47/)). Unconditional right to object to direct marketing ([Art. 21](https://gdpr-info.eu/art-21-gdpr/)). Duty to inform people when data was not collected from them ([Art. 14](https://gdpr-info.eu/art-14-gdpr/)). Electronic marketing also falls under national ePrivacy rules (e.g. UK PECR), where corporate addresses are generally treated differently from sole traders ([LexisNexis Q&A summary](https://www.lexisnexis.com/en-gb/legal/q-a/when-marketing-to-sole-traders-partnerships-or-small-limited-companies-via-text-e-mail-do-the-recipients)). VERIFY with a primary ICO page before quoting (the old ICO B2B URL now returns 404).

### Data sources: Google vs Serper
- **Google Maps Platform ToS 3.2.3(a) "No Scraping"**: customers will not "export, extract, or otherwise scrape Google Maps Content for use outside the Services", including "copy and save business names, addresses, or user reviews"; 3.2.3(b) bars caching except as permitted ([GMP Terms](https://cloud.google.com/maps-platform/terms)). This binds Maps Platform API customers, so storing Places API results in Postgres would conflict with it.
- **Google Terms of Service** prohibit "using automated means to access content from any of our services in violation of the machine-readable instructions on our web pages (for example, robots.txt ...)" ([Google ToS](https://policies.google.com/terms)).
- **Serper**: states it "is not affiliated with or endorsed by Google" and "provides web-scraped data collected from public domain sources". It is B2B only. Its data licence forbids misrepresenting the source/ownership or stripping attribution and copyright notices, and it warns that third-party content may carry IP rights. The usage licence forbids mirroring its materials "as-is with no-value-added" and circumventing key limits. UK governing law ([Serper Terms](https://serper.dev/terms)). The terms say nothing explicit about storing results, but reselling raw result dumps would be close to the "no-value-added" mirroring clause. Careful framing: siteless does not access Google directly. It calls a third-party SERP API, which takes on the collection risk under its own terms. That **does not** make Google's terms inapplicable to the data, and the README must not claim it is "Google-approved" or "legal".

### Draft README section (~25 lines)

```markdown
### Ethics and legal

siteless helps you find businesses that may want a website. It is a research tool, not a spam cannon. This section is not legal advice. Check the rules where you and your recipients are.

**Where the data comes from.** siteless never loads Google pages itself. It calls the
[Serper.dev](https://serper.dev) API, a third-party service that is
[not affiliated with Google](https://serper.dev/terms). Serper's terms ask you to keep source attribution
and not to resell raw results as-is. Google's own [Maps Platform terms](https://cloud.google.com/maps-platform/terms)
forbid scraping or storing Maps content from Google's APIs, which is why siteless does not use them. Using a
third-party API does not make the underlying data yours. Store only what you need, and delete it when you are done.

**Before you email (Canada, CASL).** A cold commercial email needs consent. An address the business published
itself, with no "no solicitation" note, can give *implied* consent, but only for messages relevant to its business,
and [the CRTC says](https://crtc.gc.ca/eng/com500/faq500.htm) an address copied into a list by a third party
does not create consent on its own. Every message must identify you and include a working unsubscribe that you
honour within 10 business days.

**Before you call (Canada).** Calls to businesses are exempt from the National Do Not Call List, but you must still
[register as a telemarketer](https://crtc.gc.ca/eng/phone/telemarketing/reg.htm), keep your own do-not-call list,
say who you are, and call only during permitted hours. A sole trader's cell phone may count as a consumer line.

**US and EU.** [CAN-SPAM](https://www.ftc.gov/business-guidance/resources/can-spam-act-compliance-guide-business)
applies to B2B email: honest headers, a postal address, and an opt-out honoured within 10 business days. Under
GDPR, sole traders are people. Marketing to them needs a
[legitimate-interest assessment](https://gdpr-info.eu/recitals/no-47/) and respect for their
[right to object](https://gdpr-info.eu/art-21-gdpr/).

**What siteless does to help:** a do-not-contact flag on every lead, a source URL and fetch date on every record,
no bulk-send feature, and one-command deletion of a run's data.
```
(The last line assumes features the plan should include. Drop any that are not built.)

---

### 3. Cost facts

### Serper.dev
- Free: **2,500 queries** at signup, no credit card ([serper.dev](https://serper.dev/) via search snippet). Third-party writeups say it is a one-time allowance ([apiserpent](https://apiserpent.com/blog/serper-pricing-credits-explained)).
- Prepaid packs, credits valid 6 months, no subscription ([serper.dev](https://serper.dev/)):

| Pack | Price | Credits | $/1k credits | Rate limit |
|---|---|---|---|---|
| Starter | $50 | 50k | $1.00 | 50 qps |
| Standard | $375 | 500k | $0.75 | 100 qps |
| Scale | $1,250 | 2.5M | $0.50 | 200 qps |
| Ultimate | $3,750 | 12.5M | $0.30 | 300 qps |

- **Maps endpoint = 3 credits per request/page** (VERIFY in the Serper playground; sources: [apis.io Serper listing](https://apis.io/providers/serper/), plus a SERP-API comparison and a Crawl4AI-vs-Serper writeup surfaced in the same Firecrawl search). Web search is 1 credit for 1-10 results and 2 credits for 11-100 (same comparison source).
- Refunds: full refund only within 7 days and if under 20% of credits were used ([Serper Terms](https://serper.dev/terms)).

### LLM (OpenAI, Dec 2026), per 1M tokens, Standard tier ([OpenAI pricing](https://developers.openai.com/api/docs/pricing))

| Model | Input | Cached input | Output |
|---|---|---|---|
| gpt-6-luna (cheapest current) | $0.10 | $0.01 | $0.50 |
| gpt-6.1-terra | $1.00 | $0.05 | $5.00 |
| gpt-6.2-sol | $2.00 | $0.10 | $10.00 |

Batch is about 50% off and background requests 30-40% off ([OpenAI pricing](https://developers.openai.com/api/docs/pricing)). gpt-4.1-mini now appears only as "Deprecated" in the fine-tuning table, and self-serve fine-tuning closes 2026-12-15 ([same page](https://developers.openai.com/api/docs/pricing)). Use `gpt-6-luna` as the default for the planner and critic, and make the model configurable.

### "A typical run costs X" (worked estimate, our assumptions)
Assume one city, 40 planned queries × 2 pages = 80 Maps requests × 3 credits = **240 credits**:
- Serper: 240 × $1.00/1k = **$0.24** on Starter; $0.07 on Ultimate. The free 2,500 credits cover about 10 such runs.
- LLM: about 10 planner/critic calls × ~3k input + ~1k output tokens = 30k in / 10k out on gpt-6-luna = $0.003 + $0.005 ≈ **$0.01**.
- **Total ≈ $0.25 per city run, over 95% of it Serper.** README line: "A typical city run costs about $0.25 (mostly Serper credits). The free Serper tier covers your first ~10 runs." Before publishing, recompute with real token counts from the eval logs.

## 4. Design brief

Scope: the web app (search, live run, results table and map, history, settings, onboarding) and the landing page.
Every rule names the board it comes from and the source studied (fetched 2026-12-19 with Firecrawl).

### 0. Sources studied

| Board | Source | What was taken |
|---|---|---|
| UI design: Linear | https://linear.app (branding scrape), https://linear.app/now/how-we-redesigned-the-linear-ui | Inter 15px body, 4px base, 8px radius, bg `#08090A`, text `#F7F8F8`; layered 1px ring + soft shadow; theme built from 3 inputs (base, accent, contrast) in LCH; "inverted L" chrome; fewer, quieter borders |
| Design system values | https://vercel.com/geist/colors, npm `geist@1.10.0` | 10-step scale roles: 1-3 component bg (default/hover/active), 4-6 borders, 7-8 high-contrast bg, 9-10 text. "Draw each border once." "Keep material shadows translucent." |
| Search: Airbnb | https://www.airbnb.com/s/Montreal/homes (branding scrape) | 12px radius, white pill buttons with layered shadow `0 0 0 1px rgba(0,0,0,.02), 0 2px 6px rgba(0,0,0,.04), 0 4px 8px rgba(0,0,0,.1)`; segmented search pill; list/map split; price pins; card-pin hover sync |
| Art direction: Aesop | https://www.aesop.com (branding scrape) | Warm paper bg `#FFFEF2`, ink `#333333`, terracotta `#CA432F`, salmon `#FF816B`, hairline `#D6D5CC`, 0-3px radius, one sans (Suisse Intl) set small and calm |
| Landing: Stripe | https://stripe.com (branding scrape) | Söhne, 48px h1, ink `#061B31`, single accent `#533AFD`, deep soft shadow `0 30px 45px -30px rgba(50,50,93,.25), 0 18px 36px -18px rgba(0,0,0,.1)` for product shots |
| Interactions: Framer | https://www.framer.com (branding scrape) | Black canvas, white primary button 8px radius, multi-layer micro shadows `0 .3px .78px -1.33px rgba(0,0,0,.15), 0 1.14px 2.98px -2.67px rgba(0,0,0,.13), 0 5px 13px -4px rgba(0,0,0,.04)` |
| Typography: Pentagram | https://www.pentagram.com (branding scrape) | One grotesk (Plain) for everything; large size jumps (16/18 body vs 52px display); 4px radius; pure ink on white |
| Minimalism: Muji | https://metropolismag.com/projects/kenya-hara-breaks-down-muji-unique-appeal/ (muji.com returned 403) | "This will do", not "this is what I want": no ornament that does not carry information |
| Animation: Apple | https://developer.apple.com/design/human-interface-guidelines/motion | Purposeful motion; avoid motion on frequent interactions; let people cancel motion; never rely on motion alone |
| Motion engineering | https://emilkowal.ski/ui/great-animations | ease-out, <300ms, never animate keyboard-initiated actions, animate only transform/opacity, interruptible CSS transitions, reduced-motion fallback to opacity |
| Dashboard: Notion | https://www.notion.com/help/views-filters-and-sorts | Named view tabs; per-view layout, property visibility, filter, sort, group; side peek for detail; copy link to view |
| Onboarding: Duolingo | https://goodux.appcues.com/blog/duolingo-user-onboarding, https://usabilitygeek.com/ux-case-study-duolingo/, https://pageflows.com/post/ios/onboarding/duolingo/ | Value before signup, one question per screen, progress bar, instant feedback per answer, ends inside the real product |
| Command palette | https://github.com/dip/cmdk (`cmdk@1.1.1`) | `Command.Dialog`, groups, built-in filtering, accessible combobox |

Versions checked on npm today: `cmdk 1.1.1`, `motion 15.0.3`, `maplibre-gl 6.23.0`, `geist 1.10.0`.

### 1. Principles (one line each)

1. Data is the hero. Chrome recedes to an inverted L (sidebar plus top bar), as in Linear's redesign. [Linear]
2. One accent, used only for "act here" and "this is selected". Everything else is warm neutral. [Aesop, Stripe]
3. Warm, not clinical. Paper and ink neutrals, a terracotta accent. This is what makes siteless not look like another Linear clone. [Aesop]
4. If it does not carry information, remove it. No gradients in the app, no illustrations in tables, no decorative icons. [Muji]
5. Motion explains a change of state, then gets out of the way. Keyboard actions are instant. [Apple, Emil Kowalski]
6. Every action has a key. Mouse is the fallback. [Linear]

### 2. Color tokens

Built the way Linear describes: from base, accent and contrast, with Geist's step roles. Ship as CSS variables on `:root` and `.dark`; Tailwind v4 `@theme` maps them. Neutrals are warm (slight yellow-red hue), from Aesop's paper `#FFFEF2` and hairline `#D6D5CC`, toned toward neutral so dense tables stay readable.

| Token | Role (Geist step) | Light | Dark |
|---|---|---|---|
| `--bg` | page | `#FBFAF7` | `#0C0B0A` |
| `--surface` | cards, table, popovers (1) | `#FFFFFF` | `#141311` |
| `--surface-hover` | row hover (2) | `#F4F2ED` | `#1C1A18` |
| `--surface-active` | selected row, pressed (3) | `#ECE9E2` | `#24211E` |
| `--border` | dividers, card edges (4) | `#E6E3DC` | `#2A2724` |
| `--border-hover` | (5) | `#D6D2C8` | `#3A3632` |
| `--border-control` | input and checkbox edges, needs 3:1 (6) | `#8A857C` | `#706B63` |
| `--text` | primary (10) | `#1C1B19` | `#F2EFEA` |
| `--text-muted` | secondary text, labels (9) | `#6B675F` | `#A39E95` |
| `--text-subtle` | timestamps, hints | `#77726A` | `#857F76` |
| `--accent` | primary button, focus ring, selected pin | `#B4432A` | `#EE7E5E` |
| `--accent-fg` | text on accent | `#FFFFFF` | `#1A0E0A` |
| `--accent-soft` | selected row tint, badge bg | `#B4432A14` (8%) | `#EE7E5E1F` (12%) |
| `--success` | "no website" verified, run done | `#1F7A4D` | `#4CC38A` |
| `--warning` | partial run, rate limit | `#9A5B00` | `#E5A63B` |
| `--danger` | error, destructive | `#B42318` | `#F2685A` |
| `--overlay` | dialog scrim | `rgba(28,27,25,.32)` | `rgba(0,0,0,.6)` |

Contrast, measured with the WCAG 2.x formula (script in the scratchpad):
- Text on bg: light 16.5:1, dark 17.2:1 (AAA).
- Muted text: light 5.4:1, dark 7.4:1 (AA). Muted on `--surface-hover` in dark: 6.5:1.
- Subtle text: light 4.57:1, dark 4.96:1. AA for body text, so it is safe for timestamps.
- Accent as text or link: light 5.3:1 on bg, dark 7.3:1. White on accent 5.56:1, dark fg on dark accent 7.0:1. AA for button labels at any size.
- Status colors on surface: success 5.3 / 8.4, warning 5.4 / 8.7, danger 6.6 / 6.1 (light / dark). All AA.
- `--border-control`: 3.5:1 (light), 3.5:1 (dark). Meets WCAG 1.4.11 for UI components. `--border` (1.45:1) is decorative only; never use it as the only edge of a control.
- Status is never shown by color alone: always an icon and a word too. [Apple: "make motion optional", same rule for color]

Accent derivation: Aesop terracotta `#CA432F` darkened to `#B4432A` to pass AA on white; dark mode uses Aesop's salmon `#FF816B` toned to `#EE7E5E`. Linear's indigo `#5E6AD2` and Stripe's `#533AFD` were rejected because they read as yet another dev tool.

Map: use a muted basemap (Protomaps or CARTO "Positron" for light, "Dark Matter" for dark) via `maplibre-gl`, desaturated so the only saturated thing on the map is the accent pin.

### 3. Typography

Fonts, all free through `next/font`:
- UI: **Geist Sans** (`next/font/google` "Geist", or the `geist` package). Variable, tabular figures available, made for dense UI. Linear uses Inter at 15px; Geist is its closest free peer with better small sizes. [Linear, Vercel Geist]
- Numbers, phone numbers, coordinates, keys: **Geist Mono**. [Linear uses Berkeley Mono for the same role]
- Display: **Instrument Serif** (`next/font/google`, 400 + italic only). Landing hero, onboarding titles, empty-state headlines, run title on the run page. Never in tables, buttons or forms. Serif + grotesk is Aesop's editorial tone; restricting it to a few large moments is Pentagram's "one voice, big jumps". [Aesop, Pentagram]

Scale (rem at 16px root; app body is 14px for density, like Airbnb's and Aesop's 14px body):

| Token | Size / line-height | Weight | Tracking | Use |
|---|---|---|---|---|
| `display-xl` | 64 / 68 | Instrument Serif 400 | -0.02em | landing hero only |
| `display` | 44 / 48 | Instrument Serif 400 | -0.015em | onboarding step title, landing h2 |
| `title` | 28 / 34 | Instrument Serif 400 | -0.01em | run title ("Plumbers in Laval"), empty states |
| `h1` | 20 / 28 | Geist 600 | -0.01em | page titles (History, Settings) |
| `h2` | 16 / 24 | Geist 600 | 0 | section headings |
| `body` | 14 / 20 | Geist 400 | 0 | default app text |
| `body-strong` | 14 / 20 | Geist 500 | 0 | business name in row |
| `small` | 13 / 18 | Geist 400 | 0 | secondary row line, table cells |
| `caption` | 12 / 16 | Geist 500 | +0.01em | column headers, badges, kbd hints |
| `mono` | 13 / 18 | Geist Mono 400 | 0 | phone, counts, API key masks |

Rules: two weights in the app (400 and 500/600); `font-variant-numeric: tabular-nums` on every number that updates live (counts, progress) so digits do not jitter; sentence case everywhere; max line length 68ch for prose (settings help, docs). [Pentagram, Linear]

### 4. Space, radius, border, shadow

Spacing: 4px base (Linear, Airbnb, Aesop all measured 4px). Scale: 0, 2, 4, 6, 8, 12, 16, 20, 24, 32, 40, 48, 64, 96. App gutters 16px; landing section rhythm 96px.

Density: table row 36px (compact 32px, toggle in view settings), list card 64px, control height 32px (default) / 28px (in table toolbars) / 44px (search bar, onboarding). [Linear density; 44px touch target for primary entry]

Radius: `--r-sm 4px` (badges, kbd, checkboxes), `--r-md 8px` (buttons, inputs, menus, rows), `--r-lg 12px` (cards, popovers, dialogs, map), `--r-full` (search pill, map price pins, avatars). Aesop goes square at 0-3px; we keep the small 4px for chips as its echo but use Linear's 8px for controls so the app does not feel harsh. [Linear, Airbnb, Aesop]

Borders: 1px `--border`. Draw each border once: a table inside a card loses its outer border. [Geist]

Shadows (translucent only, never opaque gray) [Geist, Linear, Framer]:
- `--shadow-xs` (buttons, pins): `0 0 0 1px rgb(0 0 0 / .04), 0 1px 2px rgb(0 0 0 / .06)`
- `--shadow-sm` (search pill at rest): Airbnb's `0 0 0 1px rgb(0 0 0 / .02), 0 2px 6px rgb(0 0 0 / .04), 0 4px 8px rgb(0 0 0 / .08)`
- `--shadow-md` (popovers, menus): `0 0 0 1px rgb(0 0 0 / .06), 0 4px 12px rgb(0 0 0 / .08), 0 12px 24px -8px rgb(0 0 0 / .12)`
- `--shadow-lg` (dialogs, command palette): `0 0 0 1px rgb(0 0 0 / .06), 0 16px 48px -12px rgb(0 0 0 / .25)`
- `--shadow-hero` (landing product shot only): Stripe's `0 30px 45px -30px rgb(50 50 93 / .25), 0 18px 36px -18px rgb(0 0 0 / .1)`
- Dark mode: shadows are barely visible, so elevation comes from a lighter surface plus Linear's inner ring `inset 0 0 0 1px rgb(255 255 255 / .04), inset 0 1px 0 rgb(255 255 255 / .04)`.

Focus ring: `outline: 2px solid var(--accent); outline-offset: 2px` on `:focus-visible` only. Never removed.

### 5. Motion

Tokens:

| Token | Value | Use |
|---|---|---|
| `--dur-instant` | 0ms | anything triggered by a key press: list navigation, palette open by ⌘K, view switch |
| `--dur-fast` | 150ms | hover color, pin scale, checkbox, tooltip in |
| `--dur-base` | 200ms | popover, menu, dropdown, side peek open |
| `--dur-slow` | 250ms | dialog, search pill expansion, onboarding step change |
| `--ease-out` | `cubic-bezier(0.23, 1, 0.32, 1)` (strong ease-out) | every enter and most transitions |
| `--ease-in-out` | `cubic-bezier(0.77, 0, 0.175, 1)` | elements moving on screen (map fly-to camera handled by MapLibre `easeTo` 400ms, the one exception to the 250ms cap) |
| `--ease-exit` | `cubic-bezier(0.4, 0, 1, 1)` at 0.75 x duration | exits are faster than enters |

What animates [Apple: purposeful, brief, precise; Emil Kowalski: ease-out, <300ms, transform + opacity only]:
- New result arriving during a live run: row fades in from `opacity 0, translateY(4px)` over 200ms; its map pin scales from 0.6 to 1 over 150ms. Arrivals are batched per animation frame and only the first 20 visible rows animate; the rest just appear.
- Result counter: digits change with no tween (tabular numbers hold their width), plus a single 150ms accent flash on the "+N new" chip.
- Search pill: active segment's white "thumb" slides between segments (transform only, 200ms) as in Airbnb.
- Popovers and menus: `opacity 0 → 1`, `scale .97 → 1`, origin at the trigger. 200ms.
- Side peek (business detail): `translateX(16px) → 0` plus fade, 200ms.
- Onboarding steps: crossfade plus 8px horizontal slide, 250ms. The step-completion check gets one spring (Motion `type: "spring", bounce: 0.25, duration: 0.4`): the single "delight" moment. [Duolingo, Framer]

What never animates: table sort, filter apply, keyboard row selection, palette open from the keyboard, theme switch, page navigation, anything in a loop except the live-run indicator. Layout properties (width, height, top, padding) are never animated; use `transform`, `opacity`, and `grid-template-rows: 0fr → 1fr` for the one accordion.

Live indicator: a 6px accent dot with a 2s opacity pulse (1 → .4). The only looping animation in the app. [Apple: avoid sustained oscillation, so keep it small and low amplitude]

Reduced motion: under `@media (prefers-reduced-motion: reduce)`, every transform transition becomes an opacity-only fade at `--dur-fast`, the pulse stops (static dot + the word "Live"), map `easeTo` becomes `jumpTo`, and Motion's `useReducedMotion()` disables springs. Use CSS transitions over keyframes so every animation can be interrupted. [Apple: let people cancel motion; Emil Kowalski]

### 6. Layout

App shell (inverted L) [Linear]: left sidebar 232px (collapsible to 52px with `[`), containing New search, Runs (history), Saved views, Settings, and at the bottom the theme toggle and a `?` shortcut hint. Top bar 48px: breadcrumb (Runs / Plumbers in Laval), view tabs, run actions on the right.

Pages:
- `/` New search: centered search pill, recent runs below as a quiet list, plus a few one-click example chips ("Roofers in Austin", "Hair salons in Lyon").
- `/runs`: history table (query, place, status, found, no-website count, cost, started). Notion-style table, no map.
- `/runs/[id]`: run progress header, then the split view (list | map). Fills live.
- `/runs/[id]/table`: the full results database (same data as the split view, a different view tab).
- `/settings`: API keys, model provider, defaults, export defaults, appearance.
- `/welcome`: onboarding (first run only).

### 7. Components

### 7.1 Smart search bar [Airbnb]
- Full-radius pill, 64px tall on `/` (44px compact version in the top bar of a run page), `--surface`, `--shadow-sm`, three segments split by 1px vertical dividers that hide next to the active segment.
- Segments: **Niche** ("What business?", e.g. "plumbers"), **Where** ("City, region or postcode"), **Filters** ("Any rating · Any size"). Each segment has a 12px caption label above a 14px value, as Airbnb's "Where / Check in / Who".
- Focus: the pill bg changes to `--surface-hover` and the active segment becomes a raised white thumb (`--surface` + `--shadow-xs`) that slides between segments. A 12px-radius dropdown panel opens under the active segment:
  - Niche: AI suggestions as you type ("plumbers → also: drain cleaning, water heater repair, emergency plumber"), each with a checkbox, so the planner's expansion is visible and editable before the run starts. This is the product's key moment; it must not be hidden.
  - Where: place autocomplete plus a "search this map area" option; a radius chip (5 / 10 / 25 km).
  - Filters: min rating, min reviews, has phone, category exclusions, max searches (cost cap) with a live cost estimate in mono.
- Submit: a 48px circular accent button at the right end with a search icon; it widens to show "Search" while the pill is focused (Airbnb behavior), 200ms.
- Keys: `/` focuses Niche from anywhere; `Tab` / `Shift+Tab` move between segments; `↓` enters the suggestion list; `Enter` on the last segment runs; `Esc` collapses.
- Natural-language paste: typing "plumbers in Laval" into Niche splits it into Niche + Where automatically with a 150ms flash on the Where segment.

### 7.2 Map / list split [Airbnb]
- Default split 45% list / 55% map, draggable divider (min list 360px), `M` toggles map-only / list-only / split. Below 1024px: list with a floating "Map" pill button that swaps to a full-screen map (Airbnb mobile pattern).
- Map pins: full-radius pills, `--surface` bg, `--shadow-xs`, 12px Geist 500 text showing rating ("4.8") or an initial when there is no rating. Selected or hovered pin: inverts to `--accent` bg + `--accent-fg`, scale 1.08, raised z-index. Visited pins (opened before): `--surface-active` bg. Pins cluster above 60 visible points (count in a circle). [Airbnb price pins]
- Hover sync: hovering a row highlights its pin (and pans only if the pin is off-screen); hovering a pin highlights the row and scrolls it into view only if the list is not being scrolled by the user. Keyboard `j/k` selection syncs the same way with no animation. [Airbnb]
- "Search this area" pill appears at top center of the map after a pan, as on Airbnb; it starts a follow-up run for the new bounds.

### 7.3 Result row (list side)
64px, two lines plus trailing meta:
- Line 1: business name (`body-strong`), then a category chip (`caption`, `--surface-hover` bg, `--r-sm`).
- Line 2 (`small`, muted): rating star + value + review count (mono), separator dot, neighbourhood, separator dot, phone (mono).
- Trailing: a "No website" badge (success icon + text), and on hover or focus the row actions: Copy phone `c`, Open in Maps `o`, Mark contacted `x`, Hide `h`.
- States: hover `--surface-hover`; selected `--accent-soft` bg + 2px accent bar on the left edge; new-in-this-session gets a 6px accent dot that fades after 10s; contacted rows drop to muted text with a check.
- Click or `Enter` opens a side peek (Notion) with details, map preview, notes field, and outreach status. [Notion]

### 7.4 Results table / database view [Notion]
- View tabs above the table: "All", "Not contacted", "Top rated" plus `+ New view`. Each view stores layout (Table / Split / Board-by-status), visible properties, filters, sorts, group by; views are shareable by URL (state in query string).
- Toolbar (28px controls): Filter, Sort, Group, Properties, Density, Export. Active filters show as removable chips ("Rating ≥ 4.0 ×").
- Typed property columns with header icons: Name (title), Category (select), Rating (number), Reviews (number), Phone (phone), Address (text), Neighbourhood (select), Status (select: New / Contacted / Replied / Not a fit), Found by (the expanded query that found it), First seen (date).
- Column headers `caption` muted, sticky; numbers right-aligned in mono; row height 36px; virtualised (TanStack Virtual) so 10k rows stay smooth.
- Group by Status gives a Board layout with the same cards as the list rows.
- Exports: CSV, XLSX, JSON, copy as Markdown table; "export current view" is the default so filters apply.

### 7.5 Run progress header
- Title in Instrument Serif (`title`): "Plumbers in Laval". Under it, a `small` muted line: started 2m ago, model, cost so far (mono).
- A single 4px progress bar (accent on `--surface-active`, `--r-full`) with stage labels under it: Planning → Searching (34 / 52 queries) → Checking websites → Done. Determinate when the total is known; never a spinner.
- Stats row in mono with tabular numbers: Found 312 · No website 87 · Duplicates merged 41.
- "Planner" disclosure: shows the expanded query list with per-query status (queued, running, done with count, failed with retry) so the AI is legible, not magic.
- Actions: Pause (`p`), Stop, Re-run, Export. On completion the live dot becomes a success check and a quiet toast says "Run complete. 87 businesses without a website."

### 7.6 Empty, loading, error states [Muji, Duolingo]
- Empty (no runs): Instrument Serif headline "Find businesses that still need a website.", one sentence, the search pill, three example chips. No illustration.
- Empty (filter matches nothing): inline in the table, "No results match these filters." plus a "Clear filters" button.
- Loading: skeleton rows matching the 64px row shape at `--surface-hover`, no shimmer (reduced motion friendly). During a live run, rows appear as they stream, so skeletons only show before the first result.
- Errors are specific and actionable: "Serper rejected the API key (401). Update it in Settings." with a button to the exact field. Partial failure: a warning banner in the run header, "3 of 52 searches failed", with Retry failed. Never a generic "Something went wrong".
- Toasts: Sonner, bottom-right, max 3, 4s, `--shadow-md`.

### 7.7 Command palette [Linear, cmdk]
- `cmdk` `Command.Dialog`, 640px wide, top at 20vh, `--r-lg`, `--shadow-lg`, input 48px with 16px text. Opens instantly on ⌘K / Ctrl+K (no animation for the keyboard path; a 150ms fade only when clicked).
- Groups: Actions (New search, Export current view, Toggle map, Toggle theme), Runs (recent runs by query), Results (fuzzy search across businesses in the current run), Views, Settings. Each item shows its shortcut on the right as `kbd` chips.
- Typing "plumbers in Laval" offers "Start a new search: plumbers in Laval" as the first item, so the palette is also a launcher.

### 7.8 Keyboard map [Linear]
Global: `⌘K` palette · `/` focus search · `?` shortcut sheet · `g h` go to History · `g s` go to Settings · `g n` new search · `[` toggle sidebar · `⌘⇧L` toggle theme.
Run and table: `j/k` or `↓/↑` move · `Enter` open side peek · `Esc` close or clear selection · `x` select row · `⇧ + j/k` extend selection · `c` copy phone · `o` open in Google Maps · `e` mark contacted · `h` hide · `m` cycle map view · `f` filter · `s` sort · `v` switch view · `⌘E` export view · `p` pause or resume run.
Shortcut sheet: a dialog that lists every shortcut grouped by page. Any button tooltip shows its shortcut after 500ms. All shortcuts are skipped while an input has focus (except Esc and ⌘K).

### 7.9 Onboarding: first run in 3 steps [Duolingo]
Full-screen, centered 480px column, Instrument Serif step titles at `display`, a 4px segmented progress bar at the top (3 segments), one question per screen, Back always available, `Enter` advances.
No name, email or account questions: only the keys the product needs, then value.
   **Step 1, "Connect your search."** One field: Serper API key, with a "Get a free key" link that opens Serper in a new tab. On paste, validate live with a test call; success shows the check spring plus "Key works. 2,500 free searches left." Errors say exactly what is wrong.
   **Step 2, "Pick a brain."** Provider select (OpenAI default; any OpenAI-compatible base URL under "Advanced"), one key field, same live validation. A "Skip, use simple expansion" link keeps the product usable without an LLM key.
   **Step 3, "Try your first search."** The real search pill, prefilled with a suggestion based on the browser's locale ("Plumbers in Montréal"); Enter starts a real run and drops the user straight into the live run page. No "You're all set!" dead-end screen. [Duolingo: end inside the product]
- Keys are stored locally (or server-side encrypted in self-hosted mode); the settings page shows them masked in mono with a Reveal toggle and Test button.

### 8. Landing page [Stripe, Aesop, Pentagram]
- Hero: Instrument Serif `display-xl` headline ("Every business without a website, on one map."), one Geist 18px line under it, two buttons (accent "Run it locally", secondary "View on GitHub"), then a real product shot of the split view in a 12px-radius frame with `--shadow-hero`.
- Background: warm paper `--bg`. One restrained Stripe-style element only: a soft, blurred terracotta-to-sand radial glow behind the product shot at 12% opacity. No animated mesh gradient (Muji, Apple restraint; it also costs GPU).
- Sections: How it works (3 steps with tiny looping product clips, paused under reduced motion), a code block for `docker compose up` and the MCP config (Stripe's code + product pairing), Ethics (uses Serper's API, no Google scraping), FAQ. 96px section spacing, 12-column grid, 1200px max width.

### 9. Dark mode
Default follows the OS (`prefers-color-scheme`), with a manual override stored in localStorage and set before paint (no flash) via `next-themes`. Both themes are first-class: every token above has a measured dark value, the map switches basemap, and pins keep the same contrast logic. Images in the landing page have dark variants.

### 10. Implementation notes
- Tailwind v4 `@theme` with the CSS variables above; shadcn/ui primitives (Radix) restyled to these tokens, so focus, ARIA and keyboard handling come for free.
- `next/font/google`: `Geist`, `Geist_Mono`, `Instrument_Serif` with `display: "swap"` and CSS variables `--font-sans`, `--font-mono`, `--font-display`.
- Motion: CSS transitions for most UI; `motion` (v15) only for the onboarding check spring and list item enter, with `useReducedMotion`.
- Map: `maplibre-gl` v6 with a vector basemap that needs no Google key; pins as HTML markers up to ~300, then switch to a symbol layer for performance.
- Accessibility checks in CI: axe on every page in both themes, keyboard-only Playwright test for the search to export path.
