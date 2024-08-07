"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  AtIcon,
  BackIcon,
  CloseIcon,
  CopyIcon,
  DownIcon,
  LinkIcon,
  MapIcon,
  PhoneIcon,
  PinIcon,
  TagIcon,
  UpIcon,
} from "@/components/ui/icons";
import { api, unwrap, type Lead, type PlaceStatus } from "@/lib/api/client";
import { keys } from "@/lib/api/queries";
import { formatWhen } from "@/lib/format";
import { googleMapsUrl, linkName, shortUrl } from "@/lib/links";
import { showToast } from "@/lib/toast";
import { PresenceBadge, TRIAGE } from "./presence-badge";

const NOTE_DEBOUNCE_MS = 600;
const STATUSES = Object.keys(TRIAGE) as PlaceStatus[];

async function copy(text: string, what: string) {
  try {
    await navigator.clipboard.writeText(text);
    showToast({ message: `${what} copied` }, 2500);
  } catch {
    showToast({ message: `Could not copy the ${what.toLowerCase()}; select it and copy instead` }, 4000);
  }
}

/** The note autosaves 600 ms after typing stops, and on close; "Saving…", "Note saved" or the error. */
function Note({ lead, runId }: { lead: Lead; runId: string }) {
  const client = useQueryClient();
  const queryKey = keys.leads(runId);
  const [note, setNote] = useState(lead.note);
  const save = useMutation({
    mutationFn: async (body: { note: string }) =>
      unwrap(await api.PATCH("/places/{place_id}", { params: { path: { place_id: lead.id } }, body })),
    // A live leads refetch that read the row before this save must not overwrite it. The box keeps its
    // own text, so a failed save is not rolled back and nothing typed is lost.
    onMutate: () => client.cancelQueries({ queryKey }),
    onSuccess: async (place) => {
      await client.cancelQueries({ queryKey });
      client.setQueryData<Lead[]>(queryKey, (leads) =>
        leads?.map((l) => (l.id === lead.id ? { ...l, note: place.note } : l)),
      );
    },
  });
  const { mutate } = save;

  // Escape unmounts the card with focus still in the note, and not every browser sends a blur then.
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
    <>
      <textarea
        className="input"
        aria-label="Note"
        data-note
        value={note}
        maxLength={2000}
        onChange={(e) => setNote(e.target.value)}
        placeholder="Add a note"
      />
      <p aria-live="polite" className={`text-2 ${save.isError ? "text-danger" : "text-fg-3"}`}>
        {save.isError ? save.error.message : save.isPending ? "Saving…" : save.isSuccess ? "Note saved" : " "}
      </p>
    </>
  );
}

function Action({
  href,
  onClick,
  icon,
  children,
}: {
  href?: string;
  onClick?: () => void;
  icon: ReactNode;
  children: string;
}) {
  if (href) {
    const external = href.startsWith("http");
    return (
      <a
        className="pc-act"
        href={href}
        {...(external ? { target: "_blank", rel: "noreferrer noopener" } : {})}
      >
        {icon}
        {children}
      </a>
    );
  }
  return (
    <button type="button" className="pc-act" onClick={onClick}>
      {icon}
      {children}
    </button>
  );
}

type PlaceCardProps = {
  lead: Lead;
  runId: string;
  /** Where the lead sits in the filtered results, for "3 of 128" and previous / next. */
  position: { index: number; total: number };
  onPrevious: () => void;
  onNext: () => void;
  onClose: () => void;
  onStatus: (status: PlaceStatus) => void;
};

/**
 * One lead, in the order you act on it: who it is, how to reach it, what you decided, then the facts
 * and why it scored as it did. Actions whose data is missing are left out rather than disabled.
 */
export function PlaceCard({ lead, runId, position, onPrevious, onNext, onClose, onStatus }: PlaceCardProps) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  // Focus moves into the card on open and back to the lead's row on close.
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    return () => document.querySelector<HTMLElement>(`[data-lead-id="${lead.id}"] button`)?.focus();
  }, [lead.id]);

  const tel = lead.phone_e164 ?? lead.phone;
  const phone = lead.phone_display ?? lead.phone;
  const site = lead.website ? linkName(lead.website) : null;
  const maps = googleMapsUrl(lead.place_id);
  const meta = [lead.category, lead.city].filter(Boolean);

  return (
    <div className="swap flex min-h-0 flex-1 flex-col" key={lead.id}>
      <div className="pc-back">
        <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
          <BackIcon />
          {position.total} results
        </button>
        <span className="spacer" />
        <span className="mono t3">
          {position.index + 1} of {position.total}
        </span>
        <button
          type="button"
          className="btn btn-ghost btn-sm btn-icon"
          aria-label="Previous lead"
          aria-keyshortcuts="k"
          onClick={onPrevious}
          disabled={position.index <= 0}
        >
          <UpIcon />
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-sm btn-icon"
          aria-label="Next lead"
          aria-keyshortcuts="j"
          onClick={onNext}
          disabled={position.index >= position.total - 1}
        >
          <DownIcon />
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-sm btn-icon"
          aria-label="Close details"
          aria-keyshortcuts="Escape"
          onClick={onClose}
        >
          <CloseIcon />
        </button>
      </div>

      <div className="pane-body" role="region" aria-label={lead.name}>
        <div className="pc-head">
          <h2 ref={heading} tabIndex={-1}>
            {lead.name}
          </h2>
          <div className="pc-row">
            {lead.rating !== null && (
              <span className="stars">
                {lead.rating.toFixed(1)} <i>★</i> <span className="cnt">({lead.review_count})</span>
              </span>
            )}
            {meta.map((item) => (
              <span key={item}>{item}</span>
            ))}
          </div>
          <div className="pc-row">
            <PresenceBadge presence={lead.presence} source={lead.presence === "social_only" ? site : null} />
            <span className="spacer" />
            <span className="bigscore" title={`Lead score ${lead.score} of 100`}>
              {lead.score} <small>/100</small>
            </span>
          </div>
        </div>

        {(tel || site || maps) && (
          <div className="pc-actions">
            {tel && (
              <Action href={`tel:${tel}`} icon={<PhoneIcon />}>
                Call
              </Action>
            )}
            {phone && (
              <Action onClick={() => copy(tel ?? phone, "Phone")} icon={<CopyIcon />}>
                Copy phone
              </Action>
            )}
            {lead.website && site && (
              <Action href={lead.website} icon={lead.presence === "social_only" ? <AtIcon /> : <LinkIcon />}>
                {site}
              </Action>
            )}
            {maps && (
              <Action href={maps} icon={<MapIcon />}>
                Google Maps
              </Action>
            )}
          </div>
        )}

        <section className="pc-sec">
          <h3 id={`status-${lead.id}`}>Status</h3>
          <div className="seg seg-fill" role="radiogroup" aria-labelledby={`status-${lead.id}`}>
            {STATUSES.map((status) => {
              const { label, Icon } = TRIAGE[status];
              return (
                <button
                  key={status}
                  type="button"
                  role="radio"
                  aria-checked={lead.status === status}
                  onClick={() => lead.status !== status && onStatus(status)}
                >
                  <Icon />
                  {label}
                </button>
              );
            })}
          </div>
          <Note key={lead.id} lead={lead} runId={runId} />
        </section>

        <ul className="pc-info">
          <li>
            <PinIcon />
            <span className="v" title={lead.address}>
              {lead.address}
            </span>
            <button
              type="button"
              className="btn btn-ghost btn-sm btn-icon"
              aria-label="Copy address"
              onClick={() => copy(lead.address, "Address")}
            >
              <CopyIcon />
            </button>
          </li>
          {phone && (
            <li>
              <PhoneIcon />
              <span className="v mono">{phone}</span>
              <span />
            </li>
          )}
          {lead.website && (
            <li>
              <LinkIcon />
              <a className="v" href={lead.website} target="_blank" rel="noreferrer noopener">
                {shortUrl(lead.website)}
              </a>
              <span />
            </li>
          )}
          <li>
            <TagIcon />
            <span className="v">{lead.category}</span>
            <span />
          </li>
        </ul>

        <section className="pc-sec">
          <h3>Why {lead.score}</h3>
          {lead.reasons.length ? (
            <ul className="reasons">
              {lead.reasons.map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
          ) : (
            <p className="t3">The scorer left no reasons for this lead.</p>
          )}
        </section>

        <p className="pc-foot">
          Found in this run · first seen {formatWhen(lead.first_seen_at)} · last seen{" "}
          {formatWhen(lead.last_seen_at)}
        </p>
      </div>
    </div>
  );
}
