"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { IconButton } from "@/components/ui/icon-button";
import { parseSearch } from "@/lib/parse-search";

type SearchCardProps = {
  /** What the screen shows, as a search: "plumber in Montreal" for a plan or a run. */
  text: string;
  /** Plans the search, or returns why it cannot (no place, and the map is too wide to search). */
  onSearch: (search: { niche: string; where: string }) => string | null;
};

/** The red pin mark: red means a lead, so the logo is a lead's pin. */
export function LogoMark() {
  return (
    <span aria-hidden="true" className="grid size-[22px] shrink-0 place-items-center rounded-[7px] bg-lead">
      <span className="size-2 rounded-full bg-white" />
    </span>
  );
}

/**
 * The floating search card. It stays mounted on every screen of the map, so what is being typed is
 * never lost when the panel below it changes. Before hydration, Enter submits it to the server.
 */
export function SearchCard({ text, onSearch }: SearchCardProps) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(text);
  const [error, setError] = useState<string | null>(null);
  const [typing, setTyping] = useState(false);

  // A new screen (a run opened from history, a chip) shows its search, unless the user is typing.
  const [shown, setShown] = useState(text);
  if (text !== shown) {
    setShown(text);
    if (!typing) setValue(text);
  }

  useEffect(() => {
    // Text typed before hydration is in the DOM but not in state; take it over.
    const typed = input.current?.value;
    if (typed !== undefined && typed !== value) setValue(typed);
    // Runs once on mount: later edits go through onChange.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const parsed = parseSearch(value);
    const problem = parsed.niche ? onSearch(parsed) : "Type a trade, like “plumbers in Lisbon”.";
    setError(problem);
    if (problem) input.current?.focus();
  };

  return (
    <div className="pointer-events-auto">
      <form
        role="search"
        aria-label="Search"
        action="/"
        noValidate
        onSubmit={submit}
        className="flex h-(--search-height) items-center gap-2 rounded-full bg-surface pr-1.5 pl-4 shadow-2"
      >
        <Link
          href="/"
          className="flex shrink-0 items-center gap-1.5 border-r border-border pr-2.5 text-[15px] font-bold tracking-tight text-fg no-underline"
        >
          <LogoMark />
          <span className="max-[400px]:sr-only">siteless</span>
        </Link>
        <input
          ref={input}
          id={`${id}-q`}
          data-search-input
          name="q"
          type="search"
          aria-label="Search a trade in a place"
          aria-keyshortcuts="/"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          value={value}
          onFocus={() => setTyping(true)}
          onBlur={() => setTyping(false)}
          onChange={(event) => {
            setValue(event.target.value);
            setError(null);
          }}
          placeholder="plumbers in Lisbon"
          autoComplete="off"
          spellCheck={false}
          className="h-full min-w-0 flex-1 bg-transparent text-[15px] text-fg outline-none placeholder:text-fg-3 [&::-webkit-search-cancel-button]:hidden"
        />
        <IconButton type="submit" label="Search" icon={Search} variant="action" shortcut="/" />
      </form>
      <p
        id={`${id}-error`}
        role="status"
        className={error ? "mt-2 rounded-lg bg-surface px-4 py-2 text-sm text-fg-2 shadow-2" : "sr-only"}
      >
        {error}
      </p>
    </div>
  );
}
