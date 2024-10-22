export type Shortcut = { keys: string[]; label: string };

/** Everything the keyboard does (docs/specs/maps-platform.md, Keyboard). Each has a visible control too. */
export const SHORTCUTS: { group: string; items: Shortcut[] }[] = [
  {
    group: "Anywhere",
    items: [
      { keys: ["⌘", "K"], label: "Command palette (Ctrl K on Windows and Linux)" },
      { keys: ["/"], label: "Focus the search box" },
      { keys: ["?"], label: "This list" },
      { keys: ["g", "m"], label: "Go to the map" },
      { keys: ["g", "p"], label: "Go to the pipeline" },
      { keys: ["g", "l"], label: "Go to lists" },
      { keys: ["⌘", "⇧", "L"], label: "Switch between light and dark" },
    ],
  },
  {
    group: "Places",
    items: [
      { keys: ["j"], label: "Next place (the map follows)" },
      { keys: ["k"], label: "Previous place" },
      { keys: ["↵"], label: "Open the place card" },
      { keys: ["Esc"], label: "Close the card, or clear the selection" },
      { keys: ["1", "–", "5"], label: "New, Contacted, Meeting, Won, Lost, for the place or the selection" },
      { keys: ["s"], label: "Save to a list" },
      { keys: ["f"], label: "Set a follow-up" },
      { keys: ["x"], label: "Select the place" },
      { keys: ["e"], label: "Export the results, or the selection" },
      { keys: ["⌘", "Z"], label: "Undo the last stage change" },
    ],
  },
  {
    group: "Plan",
    items: [{ keys: ["⌘", "↵"], label: "Start the run" }],
  },
];

/** Single letters can be turned off in Settings (WCAG 2.1.4); ⌘K and Esc always work. */
export const SINGLE_KEYS_NOTE = "Single-key shortcuts can be turned off in Settings.";
