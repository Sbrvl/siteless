import streamlit as st
import pandas as pd
from io import StringIO

from config import SERPER_API_KEY, DEEPSEEK_API_KEY, CITIES
from keyword_expander import get_keywords
from serper_client import search_maps, no_website
import usage_tracker

SCOPE_MAP = {
    "Montreal area": "montreal",
    "Quebec province": "quebec",
    "All of Canada": "canada",
    "Toronto to East Coast": "east_canada",
}

st.set_page_config(page_title="Lead Scraper", layout="wide")
st.title("Google Maps Lead Scraper")
st.caption("Finds businesses with no website — Canada only")

# ── Sidebar: credit meter ─────────────────────────────────────────────────────
with st.sidebar:
    st.subheader("Serper Credits")
    used = usage_tracker.load()
    limit = usage_tracker.TOTAL_LIMIT
    st.metric("Used", f"{used} / {limit}")
    st.progress(min(used / limit, 1.0))
    st.write(f"**{limit - used}** remaining")
    if st.button("Refresh counter"):
        st.rerun()

# ── Step 1: niche + scope ─────────────────────────────────────────────────────
col1, col2, col3 = st.columns([3, 1, 1])
with col1:
    niche = st.text_input("Business niche", placeholder="e.g. plumber, dentist, hair salon")
with col2:
    scope_label = st.selectbox("Scope", list(SCOPE_MAP.keys()))
with col3:
    max_leads = st.number_input("Max leads", min_value=0, value=0, step=10,
                                help="0 = no limit")

if st.button("Expand Keywords", disabled=not niche.strip(), type="primary"):
    with st.spinner("Expanding keywords with DeepSeek..."):
        kw = get_keywords(niche.strip())
    st.session_state.keywords = kw
    st.session_state.niche = niche.strip()
    st.session_state.scope_key = SCOPE_MAP[scope_label]

# ── Step 2: review terms + cities ─────────────────────────────────────────────
if "keywords" in st.session_state:
    kw = st.session_state.keywords
    cities = CITIES[st.session_state.scope_key]

    st.divider()
    st.subheader("Search terms")

    col_en, col_fr = st.columns(2)
    with col_en:
        st.write("**English**")
        for term in kw["english_terms"]:
            st.checkbox(term, value=True, key=f"en_{term}")
    with col_fr:
        st.write("**French**")
        for term in kw["french_terms"]:
            st.checkbox(term, value=True, key=f"fr_{term}")

    st.subheader("Cities")
    city_cols = st.columns(4)
    for i, (city, prov) in enumerate(cities):
        with city_cols[i % 4]:
            st.checkbox(f"{city}, {prov}", value=True, key=f"city_{city}_{prov}")

    # ── credit check ──────────────────────────────────────────────────────────
    sel_en    = [t for t in kw["english_terms"] if st.session_state.get(f"en_{t}", True)]
    sel_fr    = [t for t in kw["french_terms"]  if st.session_state.get(f"fr_{t}", True)]
    sel_cities = [(c, p) for c, p in cities if st.session_state.get(f"city_{c}_{p}", True)]
    planned   = (len(sel_en) + len(sel_fr)) * len(sel_cities)
    remaining = limit - usage_tracker.load()

    st.divider()
    info_col, btn_col = st.columns([3, 1])
    with info_col:
        if planned > remaining:
            st.warning(f"{planned} searches planned — exceeds {remaining} remaining credits")
        else:
            st.info(f"{planned} searches planned — {remaining} credits remaining")
    with btn_col:
        run = st.button("Run Search", disabled=(planned == 0), type="primary")

    if run:
        prog = st.progress(0, text="Starting searches...")
        leads = list(st.session_state.get("results", []))
        seen_ids: set[str] = set(st.session_state.get("seen_ids", []))
        pairs = [
            (term, "en") for term in sel_en
        ] + [
            (term, "fr") for term in sel_fr
        ]
        total_steps = len(pairs) * len(sel_cities)
        step = 0

        cap = int(max_leads) if max_leads > 0 else None
        run_start = len(leads)
        done = False
        for city, prov in sel_cities:
            if done:
                break
            for term, lang in pairs:
                if done:
                    break
                places = search_maps(f"{term} {city}, {prov}", lang)
                for p in places:
                    if not no_website(p):
                        continue

                    dedup_key = p.get("placeId") or f"{p.get('title','')}-{p.get('address','')}"
                    if dedup_key in seen_ids:
                        continue
                    seen_ids.add(dedup_key)

                    raw_reviews = p.get("ratingCount") or p.get("reviews", 0)
                    try:
                        review_count = int(str(raw_reviews).replace(",", "")) if raw_reviews else 0
                    except (ValueError, TypeError):
                        review_count = 0
                    try:
                        rating = float(p.get("rating") or 0)
                    except (ValueError, TypeError):
                        rating = 0.0

                    notes = ""
                    if review_count > 20 and rating > 4.5:
                        notes = f"Great reviews! ({rating}★, {review_count} reviews)"

                    leads.append({
                        "Business name":                  p.get("title", ""),
                        "Location":                       p.get("address", ""),
                        "Niche":                          st.session_state.get("niche", ""),
                        "Contact name":                   "",
                        "Website":                        "",
                        "Email":                          "",
                        "Phone":                          p.get("phoneNumber") or p.get("phone", ""),
                        "Proposed service":               "",
                        "Status":                         "",
                        "Date of outreach":               "",
                        "Date of reconnection":           "",
                        "Associated files and notes":     notes,
                    })
                    if cap and (len(leads) - run_start) >= cap:
                        done = True
                        break
                step += 1
                prog.progress(step / total_steps, text=f"{term} — {city}, {prov}")

        prog.empty()
        usage_tracker.increment(planned)
        st.session_state.results = leads
        st.session_state.seen_ids = list(seen_ids)
        st.rerun()

# ── Step 3: results ───────────────────────────────────────────────────────────
if "results" in st.session_state:
    leads = st.session_state.results
    st.divider()

    if not leads:
        st.info("No businesses without websites found for this search.")
    else:
        hdr_col, clear_col = st.columns([4, 1])
        with hdr_col:
            st.subheader(f"{len(leads)} leads found (all searches combined)")
        with clear_col:
            if st.button("Clear results"):
                st.session_state.pop("results", None)
                st.session_state.pop("seen_ids", None)
                st.rerun()
        df = pd.DataFrame(leads)
        col_order = [
            "Business name", "Location", "Niche", "Contact name",
            "Website", "Email", "Phone", "Proposed service",
            "Status", "Date of outreach", "Date of reconnection",
            "Associated files and notes",
        ]
        df = df[[c for c in col_order if c in df.columns]]
        st.dataframe(df, use_container_width=True)

        buf = StringIO()
        df.to_csv(buf, index=False)
        niche_safe = st.session_state.get("niche", "leads").replace(" ", "_")
        scope_safe = st.session_state.get("scope_key", "ca")
        st.download_button(
            label="Download CSV",
            data=buf.getvalue(),
            file_name=f"{niche_safe}_{scope_safe}_leads.csv",
            mime="text/csv",
            type="primary",
        )
