import { Kbd } from "@/components/ui/kbd";
import { Modal } from "@/components/ui/modal";
import { SHORTCUTS } from "./shortcuts";

type ShortcutSheetProps = { open: boolean; onOpenChange: (open: boolean) => void };

export function ShortcutSheet({ open, onOpenChange }: ShortcutSheetProps) {
  return (
    <Modal open={open} onOpenChange={onOpenChange} title="Keyboard shortcuts" className="max-w-[480px]">
      <div className="flex max-h-[64vh] flex-col gap-4 overflow-y-auto px-4 py-3">
        {SHORTCUTS.map(({ group, items }) => (
          <section key={group}>
            <h3 className="mb-1 text-2 font-medium text-fg-3">{group}</h3>
            <dl className="flex flex-col">
              {items.map(({ keys, label }) => (
                <div
                  key={label}
                  className="flex min-h-7 items-center justify-between gap-4 border-b border-line last:border-0"
                >
                  <dt>{label}</dt>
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
