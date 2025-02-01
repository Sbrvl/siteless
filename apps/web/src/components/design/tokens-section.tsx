import { GallerySection, Specimen } from "./specimen";

const ROLES = [
  { token: "--lead", name: "Lead", use: "No-website pins and text, the density layer" },
  { token: "--action", name: "Action", use: "Buttons, links, active filters, focus, selected tab" },
  { token: "--action-soft", name: "Action soft", use: "Pressed pills and chips, hover on secondary" },
  { token: "--star", name: "Star", use: "Rating stars only" },
];

const NEUTRALS = [
  ["--surface", "Surface"],
  ["--surface-2", "Hover"],
  ["--surface-3", "Tile"],
  ["--surface-4", "Track"],
  ["--border", "Hairline"],
  ["--border-control", "Control"],
  ["--fg-3", "Text 3"],
  ["--fg-2", "Text 2"],
  ["--fg", "Text"],
  ["--ink", "Ink"],
] as const;

const TYPE = [
  ["22", "text-2xl font-semibold", "Place name on the card"],
  ["20", "text-xl font-semibold", "Run title, drawer title"],
  ["16", "text-lg font-semibold", "Section heading, row name"],
  ["14", "text-base", "Body, rows, menus"],
  ["13", "text-sm", "Meta lines, pills, buttons"],
  ["12", "text-xs", "Captions, tags, tooltips"],
] as const;

const ELEVATION = [
  ["shadow-1", "1 · tooltips, hover cards"],
  ["shadow-2", "2 · floating map controls"],
  ["shadow-3", "3 · menus, sheets, dialogs"],
] as const;

const MOTION = [
  ["--duration-fast", "150 ms", "Hover, press, colour changes"],
  ["--duration-base", "180 ms", "Menus and popovers entering"],
  ["--duration-slow", "220 ms", "Panels, drawers, the sheet settling"],
] as const;

function Swatch({ token, name, use }: { token: string; name: string; use?: string }) {
  return (
    <div className="grid w-40 gap-2">
      <span className="h-14 rounded-md border border-border" style={{ background: `var(${token})` }} />
      <span className="text-sm font-semibold text-fg">{name}</span>
      <code className="font-mono text-xs text-fg-3">{token}</code>
      {use && <span className="text-xs text-fg-2">{use}</span>}
    </div>
  );
}

export function TokensSection() {
  return (
    <GallerySection
      id="tokens"
      title="Tokens"
      description="Two colours with one meaning each, neutral greys for everything else, Inter at six sizes, and the soft two-layer shadow of a maps app."
    >
      <Specimen
        label="The two colours"
        note="red marks a lead, blue marks an action; stars are the one exception"
      >
        <div className="flex flex-wrap gap-6">
          {ROLES.map((role) => (
            <Swatch key={role.token} {...role} />
          ))}
        </div>
      </Specimen>
      <Specimen label="Neutrals" note="everything that is not a lead or an action">
        <div className="flex flex-wrap gap-4">
          {NEUTRALS.map(([token, name]) => (
            <div key={token} className="grid w-24 gap-1.5">
              <span
                className="h-10 rounded-md border border-border"
                style={{ background: `var(${token})` }}
              />
              <span className="text-xs font-semibold text-fg">{name}</span>
              <code className="font-mono text-xs text-fg-3">{token}</code>
            </div>
          ))}
        </div>
      </Specimen>
      <Specimen label="Type" note="Inter, self-hosted, tabular figures" stack className="gap-4">
        {TYPE.map(([size, classes, use]) => (
          <div key={size} className="grid grid-cols-[48px_1fr_220px] items-baseline gap-4">
            <span className="text-xs text-fg-3 tabular-nums">{size} px</span>
            <span className={`${classes} text-fg`}>Plomberie Rosemont</span>
            <span className="text-xs text-fg-2">{use}</span>
          </div>
        ))}
      </Specimen>
      <div className="grid gap-6 md:grid-cols-2">
        <Specimen label="Radius" className="gap-6">
          {[
            ["rounded-md", "8 · controls"],
            ["rounded-lg", "12 · cards"],
            ["rounded-full", "full · pills"],
          ].map(([radius, label]) => (
            <div key={radius} className="grid justify-items-center gap-2">
              <span className={`size-16 border-2 border-fg-3 bg-surface-3 ${radius}`} />
              <span className="text-xs text-fg-2">{label}</span>
            </div>
          ))}
        </Specimen>
        <Specimen label="Elevation" className="gap-6 bg-surface-2">
          {ELEVATION.map(([shadow, label]) => (
            <div key={shadow} className="grid justify-items-center gap-2">
              <span className={`size-16 rounded-lg bg-surface ${shadow}`} />
              <span className="max-w-24 text-center text-xs text-fg-2">{label}</span>
            </div>
          ))}
        </Specimen>
      </div>
      <Specimen label="Motion" note="ease-out; none under prefers-reduced-motion" stack className="gap-2">
        {MOTION.map(([token, value, use]) => (
          <div key={token} className="grid grid-cols-[160px_64px_1fr] items-baseline gap-4 text-sm">
            <code className="font-mono text-xs text-fg-3">{token}</code>
            <span className="font-semibold text-fg tabular-nums">{value}</span>
            <span className="text-fg-2">{use}</span>
          </div>
        ))}
      </Specimen>
    </GallerySection>
  );
}
