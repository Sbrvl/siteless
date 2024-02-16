from config import SERPER_API_KEY, DEEPSEEK_API_KEY, CITIES
from keyword_expander import get_keywords
from serper_client import search_all
from exporter import export_csv, choose_output_file
import usage_tracker

SCOPE_OPTIONS = {
    "1": ("montreal", "Montreal area"),
    "2": ("quebec", "Quebec province"),
    "3": ("canada", "All of Canada"),
    "4": ("east_canada", "Toronto to East Coast"),
}

TRIM_HELP = (
    "  [enter]      Run all searches\n"
    "  c 2 4        Remove cities by number\n"
    "  e 3          Remove EN terms by number\n"
    "  f 1 5        Remove FR terms by number\n"
    "  r            Reset all removals\n"
    "  q            Quit"
)


def preview_and_trim(keywords: dict, cities: list[tuple]) -> tuple | None:
    used = usage_tracker.load()
    limit = usage_tracker.TOTAL_LIMIT

    en_terms = list(keywords["english_terms"])
    fr_terms = list(keywords["french_terms"])
    active_cities = list(cities)

    # Track which indices are active (1-based)
    en_active = list(range(len(en_terms)))
    fr_active = list(range(len(fr_terms)))
    city_active = list(range(len(active_cities)))

    orig_en = en_terms[:]
    orig_fr = fr_terms[:]
    orig_cities = active_cities[:]

    while True:
        cur_en = [orig_en[i] for i in en_active]
        cur_fr = [orig_fr[i] for i in fr_active]
        cur_cities = [orig_cities[i] for i in city_active]

        total = (len(cur_en) + len(cur_fr)) * len(cur_cities)
        rem = limit - used

        print("\n" + "─" * 52)
        print(f"  Serper credits: {used} used / {limit} total  ({rem} remaining)")
        print(f"  This run: {total} searches", end="")
        if total > rem:
            print(f"  ⚠ EXCEEDS remaining by {total - rem}", end="")
        print("\n" + "─" * 52)

        print(f"\n  Cities ({len(cur_cities)}):")
        for idx, (city, prov) in enumerate(orig_cities, 1):
            active = (idx - 1) in city_active
            marker = "  " if active else "✗ "
            print(f"    {marker}{idx}. {city}, {prov}")

        print(f"\n  EN terms ({len(cur_en)}):")
        for idx, term in enumerate(orig_en, 1):
            active = (idx - 1) in en_active
            marker = "  " if active else "✗ "
            print(f"    {marker}{idx}. {term}")

        print(f"\n  FR terms ({len(cur_fr)}):")
        for idx, term in enumerate(orig_fr, 1):
            active = (idx - 1) in fr_active
            marker = "  " if active else "✗ "
            print(f"    {marker}{idx}. {term}")

        print(f"\n{TRIM_HELP}\n")
        choice = input("  > ").strip().lower()

        if not choice:
            if total > rem:
                confirm = input(f"  ⚠ This will exceed your limit. Continue anyway? [y/N]: ").strip().lower()
                if confirm != "y":
                    continue
            return {"english_terms": cur_en, "french_terms": cur_fr}, cur_cities, total

        elif choice == "q":
            return None

        elif choice == "r":
            en_active = list(range(len(orig_en)))
            fr_active = list(range(len(orig_fr)))
            city_active = list(range(len(orig_cities)))

        elif choice.startswith("c "):
            nums = _parse_nums(choice[2:])
            city_active = [i for i in city_active if (i + 1) not in nums]

        elif choice.startswith("e "):
            nums = _parse_nums(choice[2:])
            en_active = [i for i in en_active if (i + 1) not in nums]

        elif choice.startswith("f "):
            nums = _parse_nums(choice[2:])
            fr_active = [i for i in fr_active if (i + 1) not in nums]

        else:
            print("  Unrecognised command. See options above.")


def _parse_nums(s: str) -> set[int]:
    result = set()
    for part in s.split():
        try:
            result.add(int(part))
        except ValueError:
            pass
    return result


def main():
    print("\n=== Google Maps Lead Scraper — No-Website Filter ===\n")

    if not SERPER_API_KEY:
        print("[error] SERPER_API_KEY missing from .env")
        return
    if not DEEPSEEK_API_KEY:
        print("[error] DEEPSEEK_API_KEY missing from .env")
        return

    csv_file = choose_output_file()
    if csv_file:
        print(f"\n  Appending to: {csv_file}")
    else:
        print("\n  A new CSV file will be created after the first search.")

    while True:
        niche = input("\n  Niche (e.g. plumber, dentist, gym): ").strip()
        if not niche:
            print("[error] Niche cannot be empty.")
            continue

        print("\n  Scope:")
        for key, (_, label) in SCOPE_OPTIONS.items():
            print(f"    {key}. {label}")
        scope_input = input("  Choice [1]: ").strip() or "1"
        scope_key, _ = SCOPE_OPTIONS.get(scope_input, SCOPE_OPTIONS["1"])
        cities = CITIES[scope_key]

        print(f"\n[1/3] Expanding '{niche}' → EN + FR terms via DeepSeek v4-flash...")
        keywords = get_keywords(niche)
        print(f"  EN: {keywords['english_terms']}")
        print(f"  FR: {keywords['french_terms']}")

        print("\n[2/3] Review & trim your search plan:")
        result = preview_and_trim(keywords, cities)
        if result is None:
            print("  Cancelled.")
        else:
            trimmed_keywords, trimmed_cities, search_count = result

            print(f"\n  Running {search_count} searches...")
            leads = search_all(trimmed_keywords, trimmed_cities)

            usage_tracker.increment(search_count)
            new_used = usage_tracker.load()
            print(f"\n  Credits after this run: {new_used} / {usage_tracker.TOTAL_LIMIT}")

            if not leads:
                print("\n  No leads found (all businesses had websites, or no results).")
            else:
                print(f"\n[3/3] Exporting {len(leads)} leads...")
                csv_file = export_csv(leads, niche, scope_key, csv_file)
                print(f"\n  → {csv_file}  ({len(leads)} leads)")

        another = input("\n  Run another search? [y/N]: ").strip().lower()
        if another != "y":
            break

    print("\n[done]")


if __name__ == "__main__":
    main()
