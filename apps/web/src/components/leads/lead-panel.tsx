"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { CloseIcon, PhoneIcon } from "@/components/ui/icons";
import { api, unwrap, type Lead, type PlaceStatus } from "@/lib/api/client";
import { keys } from "@/lib/api/queries";
import { PresenceBadge, ScorePill } from "./presence-badge";

const STATUSES: Record<PlaceStatus, string> = {
  new: "New",
  contacted: "Contacted",
  skipped: "Skipped",
  won: "Won",
};

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2 border-t border-border px-5 py-4">
      <h3 className="text-caption font-medium text-muted">{title}</h3>
      {children}
    </section>
  );
}

function Bullets({ items, empty }: { items: string[]; empty: string }) {
  if (items.length === 0) return <p className="text-small text-subtle">{empty}</p>;
  return (
    <ul className="flex list-disc flex-col gap-1 pl-4 text-small text-text marker:text-subtle">
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}

const NOTE_DEBOUNCE_MS = 800;

/** Status and note, saved to the place (decision D14) and carried into exports. */
function Triage({ lead, runId }: { lead: Lead; runId: string }) {
  const client = useQueryClient();
  const queryKey = keys.leads(runId);
  const [note, setNote] = useState(lead.note);
  const write = (fields: Partial<Pick<Lead, "status" | "note">>) =>
    client.setQueryData<Lead[]>(queryKey, (leads) =>
      leads?.map((l) => (l.id === lead.id ? { ...l, ...fields } : l)),
    );
  const save = useMutation({
    mutationFn: async (body: { status?: PlaceStatus; note?: string }) =>
      unwrap(await api.PATCH("/places/{place_id}", { params: { path: { place_id: lead.id } }, body })),
    // A live leads refetch that read the row before this save must not overwrite it. Only the status
    // is shown from the cache; the note box keeps its own text, so a failed note is not rolled back.
    onMutate: async (body) => {
      await client.cancelQueries({ queryKey });
      const previous = client.getQueryData<Lead[]>(queryKey);
      if (body.status) write({ status: body.status });
      return { previous };
    },
    onError: (_error, _body, context) => context && client.setQueryData(queryKey, context.previous),
    onSuccess: async (place) => {
      await client.cancelQueries({ queryKey });
      write({ status: place.status, note: place.note });
    },
  });
  const { mutate } = save;

  // Save shortly after typing stops, and save what is left when the panel closes: Escape unmounts it
  // with focus still in the note, and not every browser sends a blur then.
  const pending = useRef<string | null>(null);
  useEffect(() => {
    pending.current = note !== lead.note ? note : null;
    if (note === lead.note) return;
    const timer = setTimeout(() => mutate({ note }), NOTE_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [note, lead.note, mutate]);
  useEffect(
    () => () => {
      if (pending.current !== null) mutate({ note: pending.current });
    },
    [mutate],
  );

  return (
    <Block title="Triage">
      <label className="flex items-center justify-between gap-3 text-small">
        Status
        <select
          value={lead.status}
          onChange={(e) => mutate({ status: e.target.value as PlaceStatus })}
          className="h-8 rounded-md border border-border-control bg-surface px-2 text-text"
        >
          {(Object.keys(STATUSES) as PlaceStatus[]).map((status) => (
            <option key={status} value={status}>
              {STATUSES[status]}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1.5 text-small">
        Note
        <textarea
          value={note}
          maxLength={2000}
          rows={3}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Called Tuesday, call back after 3pm"
          className="resize-y rounded-md border border-border-control bg-surface px-2.5 py-2 text-text placeholder:text-subtle"
        />
      </label>
      <p aria-live="polite" className={`text-caption ${save.isError ? "text-danger" : "text-subtle"}`}>
        {save.isError ? save.error.message : save.isPending ? "Saving…" : save.isSuccess ? "Saved" : "\u00a0"}
      </p>
    </Block>
  );
}

export function LeadPanel({ lead, runId, onClose }: { lead: Lead; runId: string; onClose: () => void }) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  // Focus moves into the panel, which comes after the list and map, and back to the row on close.
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
    return () => document.querySelector<HTMLElement>(`[data-lead-id="${lead.id}"] button`)?.focus();
  }, [lead.id]);

  const tel = lead.phone_e164 ?? lead.phone;
  return (
    <aside
      aria-label={lead.name}
      className="peek flex h-full flex-col overflow-y-auto border-l border-border bg-surface shadow-md"
    >
      <div className="flex items-start gap-3 px-5 pt-5 pb-4">
        <div className="min-w-0 flex-1">
          <h2 ref={heading} tabIndex={-1} className="text-h1 font-semibold text-balance outline-none">
            {lead.name}
          </h2>
          <p className="mt-0.5 text-small text-muted">
            {lead.category} · {lead.city}
          </p>
          <div className="mt-3 flex items-center gap-3">
            <ScorePill score={lead.score} />
            <PresenceBadge presence={lead.presence} />
            {lead.rating !== null && (
              <span className="font-mono text-caption text-muted">
                {lead.rating.toFixed(1)}★ · {lead.review_count} reviews
              </span>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close details"
          aria-keyshortcuts="Escape"
          className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted hover:bg-surface-hover hover:text-text"
        >
          <CloseIcon />
        </button>
      </div>
      <Block title="Why this score">
        <Bullets items={lead.reasons} empty="No reasons recorded." />
      </Block>
      <Block title="Web presence">
        <Bullets items={lead.signals} empty="No signals recorded." />
        {lead.website && (
          <a
            href={lead.website}
            target="_blank"
            rel="noreferrer noopener"
            className="truncate text-small text-accent underline"
          >
            {lead.website}
          </a>
        )}
      </Block>
      <Block title="Contact">
        <p className="text-small text-text">{lead.address}</p>
        {tel ? (
          <a
            href={`tel:${tel}`}
            className="inline-flex items-center gap-2 self-start font-mono text-small text-accent hover:underline"
          >
            <PhoneIcon width={14} height={14} />
            {lead.phone_display ?? lead.phone ?? tel}
          </a>
        ) : (
          <p className="text-small text-subtle">No phone listed.</p>
        )}
      </Block>
      <Triage key={lead.id} lead={lead} runId={runId} />
    </aside>
  );
}
