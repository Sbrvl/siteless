"use client";

import { Copy, Globe, Mail, MessageSquareText, Phone, RefreshCw, Send } from "lucide-react";
import { useState } from "react";
import { Button, buttonClasses } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Segmented } from "@/components/ui/segmented";
import { Skeleton } from "@/components/ui/skeleton";
import type { Place } from "@/lib/api/client";
import { ApiError } from "@/lib/api/client";
import { mailtoHref, useDraftPitch, usePitch, type Channel, type Pitch } from "@/lib/api/pitches";
import { formatWhen } from "@/lib/format";
import { showToast } from "@/lib/toast";

const CHANNELS = [
  { value: "email", label: "Email", icon: Mail },
  { value: "call", label: "Call", icon: Phone },
] as const;

/** The languages the drafter writes; "" sends none, so the API uses the plan's language. */
export const PITCH_LANGUAGES: { value: string; label: string }[] = [
  { value: "", label: "Plan's language" },
  { value: "en", label: "English" },
  { value: "fr", label: "Français" },
  { value: "de", label: "Deutsch" },
  { value: "es", label: "Español" },
  { value: "pt", label: "Português" },
  { value: "it", label: "Italiano" },
  { value: "nl", label: "Nederlands" },
];
const LANGUAGE_NAMES = Object.fromEntries(PITCH_LANGUAGES.slice(1).map(({ value, label }) => [value, label]));

/** Where a pitch came from, in one quiet line. */
export function pitchSource(pitch: Pick<Pitch, "drafter" | "language" | "created_at">): string {
  const by = pitch.drafter === "llm" ? "Written by the AI model" : "From a template, free";
  const language = LANGUAGE_NAMES[pitch.language] ?? pitch.language;
  return `${by} · ${language} · ${formatWhen(pitch.created_at)}`;
}

/** The text that goes on the clipboard: subject and body for an email; opener and points for a call. */
export function pitchText(pitch: Pitch): string {
  if (pitch.channel === "email") return `${pitch.subject}\n\n${pitch.body}`;
  const points = (pitch.talking_points ?? []).map((point) => `- ${point}`).join("\n");
  return points ? `${pitch.body}\n\n${points}` : pitch.body;
}

async function copyPitch(pitch: Pitch) {
  try {
    await navigator.clipboard.writeText(pitchText(pitch));
    showToast({ message: pitch.channel === "email" ? "Copied the email" : "Copied the call script" });
  } catch {
    showToast({ message: "Could not copy: the browser blocked the clipboard. Select the text instead." });
  }
}

function HasWebsite() {
  return (
    <EmptyState
      icon={Globe}
      title="This place has its own website"
      description="Pitches are for places without one, so there is nothing to draft here."
    />
  );
}

/** Pitch: an email or a call script drafted from the place's own facts, to copy or open in a mail app. */
export function PitchTab({ place }: { place: Place }) {
  const [channel, setChannel] = useState<Channel>("email");
  const [language, setLanguage] = useState("");
  const hasSite = place.presence === "has_site";
  const pitch = usePitch(place.id, channel, !hasSite);
  const draft = useDraftPitch(place.id);
  const draftFailed = draft.error instanceof ApiError ? draft.error : null;

  if (hasSite || draftFailed?.status === 409) return <HasWebsite />;

  const current = pitch.data ?? null;
  const drafting = draft.isPending && draft.variables?.channel === channel;
  const run = () => draft.mutate({ channel, language: language || null });
  const noun = channel === "email" ? "email" : "call script";

  return (
    <div className="grid gap-4 px-6 py-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented<Channel>
          label="Channel"
          options={CHANNELS}
          value={channel}
          onValueChange={(next) => {
            draft.reset();
            setChannel(next);
          }}
        />
        <label className="flex items-center gap-2 text-sm text-fg-2">
          Language
          <select
            value={language}
            onChange={(event) => setLanguage(event.target.value)}
            className="h-9 rounded-full border border-border-strong bg-surface px-3 text-sm text-fg outline-none focus:border-action focus:ring-3 focus:ring-action-soft"
          >
            {PITCH_LANGUAGES.map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {draft.isError && (
        <ErrorState
          title={`Could not draft the ${noun}`}
          fix={draft.error.message}
          onRetry={run}
          retrying={drafting}
        />
      )}

      {pitch.isPending ? (
        <div className="grid gap-2 rounded-lg border border-border p-4" aria-label="Loading the pitch">
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-5/6" />
        </div>
      ) : pitch.isError ? (
        <ErrorState
          title="Could not load the pitch"
          fix={pitch.error.message}
          onRetry={() => pitch.refetch()}
        />
      ) : current === null ? (
        <EmptyState
          className="py-6"
          icon={MessageSquareText}
          title={`No ${noun} yet`}
          description="Drafted from this place's own facts: its name, trade, town, rating and what it lacks online."
        >
          <Button variant="primary" loading={drafting} onClick={run}>
            {drafting ? "Drafting…" : "Draft pitch"}
          </Button>
        </EmptyState>
      ) : (
        <>
          <article
            aria-label={channel === "email" ? "Email" : "Call script"}
            className="grid gap-3 rounded-lg border border-border bg-surface p-4 text-base leading-relaxed text-fg"
          >
            {current.channel === "email" && current.subject && (
              <p className="font-semibold">
                <span className="sr-only">Subject: </span>
                {current.subject}
              </p>
            )}
            {current.channel === "call" && <p className="text-sm font-medium text-fg-2">When they answer</p>}
            <p className="whitespace-pre-wrap">{current.body}</p>
            {current.channel === "call" && (current.talking_points ?? []).length > 0 && (
              <>
                <p className="text-sm font-medium text-fg-2">Points to make</p>
                <ul className="grid list-disc gap-1 pl-5">
                  {(current.talking_points ?? []).map((point) => (
                    <li key={point}>{point}</li>
                  ))}
                </ul>
              </>
            )}
          </article>
          <div className="text-sm text-fg-3">
            <p>{pitchSource(current)}</p>
            {(current.notes ?? []).map((note) => (
              <p key={note}>{note}</p>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" icon={Copy} onClick={() => copyPitch(current)}>
              Copy
            </Button>
            {current.channel === "email" && (
              <a href={mailtoHref(current)} className={buttonClasses("secondary", "sm")}>
                <Send aria-hidden="true" className="size-4" />
                Open in mail app
              </a>
            )}
            <Button
              size="sm"
              variant="primary"
              icon={RefreshCw}
              loading={drafting}
              onClick={run}
              className="ml-auto"
            >
              {drafting ? "Drafting…" : "Redraft"}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
