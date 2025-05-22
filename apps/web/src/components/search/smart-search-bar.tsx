"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type ClipboardEvent,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { SearchIcon } from "@/components/ui/icons";
import { parseSearch } from "@/lib/parse-search";
import { DEFAULT_FILTERS, describeFilters, type SearchRequest } from "@/lib/search";
import { FiltersPopover } from "./filters-popover";

type Segment = "niche" | "where" | "filters";

const THUMB_OFFSET: Record<Segment, string> = {
  niche: "translate-x-0",
  where: "translate-x-full",
  filters: "translate-x-[200%]",
};

type SmartSearchBarProps = { onSearch: (request: SearchRequest) => void };

/**
 * Niche | Where | Filters pill. "plumbers in Laval" typed or pasted into Niche splits into both fields.
 * Tab moves between segments, Enter submits, Esc closes the filters or leaves the bar.
 */
export function SmartSearchBar({ onSearch }: SmartSearchBarProps) {
  const id = useId();
  const [niche, setNiche] = useState("");
  const [where, setWhere] = useState("");
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [active, setActive] = useState<Segment | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [whereFlash, setWhereFlash] = useState(false);
  const [error, setError] = useState<{ field: "niche" | "where"; message: string } | null>(null);
  const nicheRef = useRef<HTMLInputElement>(null);
  const whereRef = useRef<HTMLInputElement>(null);
  const filtersRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (window.location.hash === "#search") nicheRef.current?.focus();
  }, []);

  function splitInto(text: string) {
    const parsed = parseSearch(text);
    if (!parsed.where) return false;
    setNiche(parsed.niche);
    setWhere(parsed.where);
    setError(null);
    setWhereFlash(true);
    window.setTimeout(() => setWhereFlash(false), 150);
    return true;
  }

  function handlePaste(event: ClipboardEvent<HTMLInputElement>) {
    if (splitInto(event.clipboardData.getData("text"))) {
      event.preventDefault();
      whereRef.current?.focus();
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = where.trim() ? { niche: niche.trim(), where: where.trim() } : parseSearch(niche);
    if (!parsed.niche) {
      setError({ field: "niche", message: "Add a type of business, like plumbers." });
      nicheRef.current?.focus();
      return;
    }
    if (!parsed.where) {
      setError({ field: "where", message: "Add a place, like Laval or H7N." });
      whereRef.current?.focus();
      return;
    }
    setError(null);
    setFiltersOpen(false);
    onSearch({ ...parsed, filters });
  }

  function handleKeyDown(event: KeyboardEvent<HTMLFormElement>) {
    if (event.key !== "Escape") return;
    if (filtersOpen) {
      setFiltersOpen(false);
      filtersRef.current?.focus();
    } else if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }

  // The accent ring sits inside the segment, since the bare inputs carry no outline of their own.
  const segmentClass = (segment: Segment) =>
    `relative z-10 flex h-full flex-col justify-center rounded-full px-6 text-left -outline-offset-2 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent ${
      active === segment
        ? "max-sm:bg-surface max-sm:ring-border-control max-sm:ring-1"
        : "hover:bg-surface-active/60"
    }`;
  // Hide the divider next to the raised segment, as Airbnb does.
  const dividerHidden = (left: Segment, right: Segment) => active === left || active === right;
  const errorId = `${id}-error`;

  return (
    <form
      role="search"
      aria-label="Find businesses without a website"
      noValidate
      onSubmit={handleSubmit}
      onKeyDown={handleKeyDown}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setActive(null);
          setFiltersOpen(false);
        }
      }}
      className="group relative w-full"
    >
      <div className="flex flex-col gap-1 rounded-3xl bg-surface p-1.5 shadow-sm transition-colors duration-(--dur-base) focus-within:bg-surface-hover sm:h-16 sm:flex-row sm:items-center sm:rounded-full">
        <div className="relative grid flex-1 grid-cols-1 sm:h-full sm:grid-cols-3">
          <span
            aria-hidden="true"
            className={`absolute inset-y-0 left-0 hidden w-1/3 rounded-full bg-surface shadow-xs ring-1 ring-border-control transition-[translate,opacity] duration-(--dur-base) ease-out motion-reduce:transition-opacity sm:block ${
              active ? `opacity-100 ${THUMB_OFFSET[active]}` : "opacity-0"
            }`}
          />

          <label className={segmentClass("niche")}>
            <span className="text-caption font-medium text-text">Niche</span>
            <input
              ref={nicheRef}
              data-search-input
              value={niche}
              onChange={(e) => {
                setNiche(e.target.value);
                if (error?.field === "niche") setError(null);
              }}
              onPaste={handlePaste}
              onFocus={() => setActive("niche")}
              onBlur={() => !where.trim() && splitInto(niche)}
              placeholder="What business?"
              autoComplete="off"
              spellCheck={false}
              aria-invalid={error?.field === "niche" || undefined}
              aria-describedby={error?.field === "niche" ? errorId : undefined}
              className="w-full bg-transparent outline-none placeholder:text-muted"
            />
          </label>

          <label
            className={`${segmentClass("where")} before:absolute before:inset-y-4 before:left-0 before:hidden before:w-px before:bg-border sm:before:block ${
              dividerHidden("niche", "where") ? "before:opacity-0" : ""
            } ${whereFlash ? "bg-accent-soft" : ""} transition-colors duration-(--dur-fast)`}
          >
            <span className="text-caption font-medium text-text">Where</span>
            <input
              ref={whereRef}
              value={where}
              onChange={(e) => {
                setWhere(e.target.value);
                if (error?.field === "where") setError(null);
              }}
              onFocus={() => setActive("where")}
              placeholder="City, region or postcode"
              autoComplete="off"
              aria-invalid={error?.field === "where" || undefined}
              aria-describedby={error?.field === "where" ? errorId : undefined}
              className="w-full bg-transparent outline-none placeholder:text-muted"
            />
          </label>

          <div className="relative">
            <button
              ref={filtersRef}
              type="button"
              aria-haspopup="dialog"
              aria-expanded={filtersOpen}
              onFocus={() => setActive("filters")}
              onClick={() => setFiltersOpen((open) => !open)}
              className={`${segmentClass("filters")} w-full before:absolute before:inset-y-4 before:left-0 before:hidden before:w-px before:bg-border sm:before:block ${
                dividerHidden("where", "filters") ? "before:opacity-0" : ""
              }`}
            >
              <span className="text-caption font-medium text-text">Filters</span>
              <span className="truncate text-muted">{describeFilters(filters)}</span>
            </button>
            {filtersOpen && <FiltersPopover filters={filters} onChange={setFilters} />}
          </div>
        </div>

        <button
          type="submit"
          aria-label="Search"
          className="inline-flex h-12 min-w-12 shrink-0 items-center justify-center gap-2 rounded-full bg-accent px-3.5 font-medium text-accent-fg shadow-xs transition-opacity duration-(--dur-fast) hover:opacity-90"
        >
          <SearchIcon width={18} height={18} strokeWidth={2.25} />
          <span className="pr-1 sm:hidden sm:group-focus-within:inline">Search</span>
        </button>
      </div>

      <p id={errorId} role="status" className="mt-2 min-h-5 px-6 text-small text-danger">
        {error?.message}
      </p>
    </form>
  );
}
