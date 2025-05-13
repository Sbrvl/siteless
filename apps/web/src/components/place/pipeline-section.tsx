"use client";

import { PanelSection } from "@/components/ui/card";
import { DatePicker } from "@/components/ui/date-picker";
import { STAGES } from "@/components/ui/status-tag";
import { Stepper } from "@/components/ui/stepper";
import type { Place, PlaceStatus } from "@/lib/api/client";
import { usePlaceField, useStatusChange } from "@/lib/api/status";
import { useAutosave, type SaveState } from "./use-autosave";

const SAVE_TEXT: Record<SaveState, string> = {
  idle: "",
  saving: "Saving…",
  saved: "Saved",
  failed: "Not saved",
};

/** Stage, note and follow-up: the stage shows at once with Undo, the note saves as you type. */
export function PipelineSection({ place }: { place: Place }) {
  const mark = useStatusChange();
  const saveField = usePlaceField();
  const note = useAutosave(place.note, (text) => saveField(place.id, { note: text }));

  return (
    <PanelSection title="Pipeline">
      <Stepper<PlaceStatus>
        label="Stage"
        steps={STAGES}
        value={place.status}
        onValueChange={(status) => status !== place.status && void mark([place.id], status)}
      />
      <label className="mt-3 block">
        <span className="sr-only">Note</span>
        <textarea
          data-note
          value={note.text}
          onChange={(event) => note.setText(event.target.value)}
          onBlur={() => void note.flush()}
          placeholder="Add a note: who you spoke to, what they need"
          className="min-h-[72px] w-full resize-y rounded-[10px] border border-border-strong bg-surface px-3 py-2.5 text-base text-fg outline-none placeholder:text-fg-3 focus:border-action focus:ring-3 focus:ring-action-soft"
        />
      </label>
      <div className="mt-1.5 flex min-h-8 items-center justify-between gap-2 text-sm text-fg-2">
        <span data-follow-up className="flex items-center gap-2">
          Follow up
          <DatePicker
            label="Follow-up"
            value={place.follow_up_at}
            onChange={(date) => void saveField(place.id, { follow_up_at: date })}
          />
        </span>
        <span role="status" className="text-xs text-fg-3">
          {SAVE_TEXT[note.state]}
        </span>
      </div>
    </PanelSection>
  );
}
