"use client";

import { useEffect, useId, useRef, useState, type ClipboardEvent, type FormEvent } from "react";
import { parseSearch } from "@/lib/parse-search";
import { addFilters, DEFAULT_FILTERS, type SearchFilters } from "@/lib/search";

type SearchBoxProps = {
  onSearch: (search: { niche: string; where: string }) => void;
  initialNiche?: string;
  initialWhere?: string;
  /** While a plan is being made the button waits instead of planning twice. */
  busy?: boolean;
  /** Sent as hidden fields so a search submitted before hydration keeps them. */
  filters?: SearchFilters;
};

/**
 * "Trade [ ] in [ ]" with an ink Plan button. Pasting or typing "plumbers in Lisbon" into Trade splits
 * it across both fields; Enter plans; a missing field is named instead of submitting.
 */
export function SearchBox({
  onSearch,
  initialNiche = "",
  initialWhere = "",
  busy = false,
  filters = DEFAULT_FILTERS,
}: SearchBoxProps) {
  const id = useId();
  const [niche, setNiche] = useState(initialNiche);
  const [where, setWhere] = useState(initialWhere);
  const [error, setError] = useState<{ field: "niche" | "where"; message: string } | null>(null);
  const nicheRef = useRef<HTMLInputElement>(null);
  const whereRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // Text typed before hydration is in the DOM but not in state; take it over.
    const typedNiche = nicheRef.current?.value;
    const typedWhere = whereRef.current?.value;
    if (typedNiche !== undefined && typedNiche !== initialNiche) setNiche(typedNiche);
    if (typedWhere !== undefined && typedWhere !== initialWhere) setWhere(typedWhere);
    if (window.location.hash === "#search") nicheRef.current?.focus();
    // Runs once on mount: later edits go through onChange.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function splitInto(text: string) {
    const parsed = parseSearch(text);
    if (!parsed.where) return false;
    setNiche(parsed.niche);
    setWhere(parsed.where);
    setError(null);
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
      setError({ field: "niche", message: "Add a trade, like plumbers." });
      nicheRef.current?.focus();
      return;
    }
    if (!parsed.where) {
      setError({ field: "where", message: "Add a place, like Lisbon or 75011." });
      whereRef.current?.focus();
      return;
    }
    setError(null);
    if (!busy) onSearch(parsed);
  }

  const errorId = `${id}-error`;
  return (
    // action and names make Enter work before hydration too; /plan splits a one-field search.
    <form role="search" aria-label="Plan a search" action="/plan" noValidate onSubmit={handleSubmit}>
      {[...addFilters(new URLSearchParams(), filters)].map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <div className="searchbox">
        <label className="sf">
          <span className="k">Trade</span>
          <input
            ref={nicheRef}
            data-search-input
            name="niche"
            aria-label="Trade"
            value={niche}
            onChange={(e) => {
              setNiche(e.target.value);
              if (error?.field === "niche") setError(null);
            }}
            onPaste={handlePaste}
            onBlur={() => !where.trim() && splitInto(niche)}
            placeholder="plumbers"
            autoComplete="off"
            spellCheck={false}
            aria-invalid={error?.field === "niche" || undefined}
            aria-describedby={error?.field === "niche" ? errorId : undefined}
          />
        </label>
        <span className="sep" aria-hidden="true" />
        <label className="sf">
          <span className="k">in</span>
          <input
            ref={whereRef}
            name="where"
            aria-label="Place"
            value={where}
            onChange={(e) => {
              setWhere(e.target.value);
              if (error?.field === "where") setError(null);
            }}
            placeholder="Lisbon, Osaka, 75011…"
            autoComplete="off"
            aria-invalid={error?.field === "where" || undefined}
            aria-describedby={error?.field === "where" ? errorId : undefined}
          />
        </label>
        <button type="submit" className="btn btn-primary" aria-disabled={busy || undefined}>
          Plan
        </button>
      </div>
      <p id={errorId} role="status" className="searchbox-error">
        {error?.message}
      </p>
    </form>
  );
}
