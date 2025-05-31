"use client";

import { useEffect, useId, useRef, useState, type ClipboardEvent, type FormEvent } from "react";
import { parseSearch } from "@/lib/parse-search";

type SearchBoxProps = {
  onSearch: (search: { niche: string; where: string }) => void;
  initialNiche?: string;
  initialWhere?: string;
  /** While a plan is being made the button waits instead of planning twice. */
  busy?: boolean;
};

/**
 * "Trade [ ] in [ ]" with an ink Plan button. Pasting or typing "plumbers in Lisbon" into Trade splits
 * it across both fields; Enter plans; a missing field is named instead of submitting.
 */
export function SearchBox({ onSearch, initialNiche = "", initialWhere = "", busy = false }: SearchBoxProps) {
  const id = useId();
  const [niche, setNiche] = useState(initialNiche);
  const [where, setWhere] = useState(initialWhere);
  const [error, setError] = useState<{ field: "niche" | "where"; message: string } | null>(null);
  const nicheRef = useRef<HTMLInputElement>(null);
  const whereRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (window.location.hash === "#search") nicheRef.current?.focus();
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
    <form role="search" aria-label="Plan a search" noValidate onSubmit={handleSubmit}>
      <div className="searchbox">
        <label className="sf">
          <span className="k">Trade</span>
          <input
            ref={nicheRef}
            data-search-input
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
