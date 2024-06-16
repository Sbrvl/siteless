import { Kbd } from "@/components/ui/kbd";
import { Modal } from "@/components/ui/modal";
import { SHORTCUTS } from "./shortcuts";

type ShortcutSheetProps = { open: boolean; onOpenChange: (open: boolean) => void };

export function ShortcutSheet({ open, onOpenChange }: ShortcutSheetProps) {
  return (
    <Modal open={open} onOpenChange={onOpenChange} title="Keyboard shortcuts" className="max-w-[480px]">
      <div className="flex max-h-[60vh] flex-col gap-5 overflow-y-auto px-5 py-4">
        {SHORTCUTS.map(({ group, items }) => (
          <section key={group}>
            <h3 className="mb-2 text-caption font-medium text-muted">{group}</h3>
            <dl className="flex flex-col gap-2">
              {items.map(({ keys, label }) => (
                <div key={label} className="flex items-center justify-between gap-4">
                  <dt className="text-text">{label}</dt>
                  <dd className="flex shrink-0 gap-1">
                    {keys.map((key) => (
                      <Kbd key={key}>{key}</Kbd>
                    ))}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </Modal>
  );
}
