import type { ReactNode } from "react";
import { cx } from "@/components/ui/class-names";

type SectionProps = { id: string; title: string; description: string; children: ReactNode };

/** One chapter of the gallery, linked from its table of contents. */
export function GallerySection({ id, title, description, children }: SectionProps) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-6 border-t border-border py-10">
      <h2 id={`${id}-title`} className="text-2xl font-semibold tracking-tight text-fg">
        {title}
      </h2>
      <p className="mt-1 max-w-[70ch] text-base text-fg-2">{description}</p>
      <div className="mt-6 grid gap-6">{children}</div>
    </section>
  );
}

type SpecimenProps = {
  label: string;
  note?: string;
  /** Stack the children full-width instead of laying them out in a wrapping row. */
  stack?: boolean;
  children: ReactNode;
  className?: string;
};

/** A labelled specimen: the component on a plain surface with its name above. */
export function Specimen({ label, note, stack = false, children, className }: SpecimenProps) {
  return (
    <figure className="m-0 grid grid-rows-[auto_1fr] gap-2">
      <figcaption className="flex items-baseline gap-2 text-xs font-medium text-fg-3">
        <span className="font-semibold text-fg-2">{label}</span>
        {note && <span>{note}</span>}
      </figcaption>
      <div
        className={cx(
          "rounded-lg border border-border bg-surface p-5",
          stack ? "grid content-start gap-3" : "flex flex-wrap items-center gap-3",
          className,
        )}
      >
        {children}
      </div>
    </figure>
  );
}
