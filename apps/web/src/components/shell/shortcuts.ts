export type Shortcut = { keys: string[]; label: string };

/** Everything the keyboard does; ⌘K and the footer hints (j k move, x select, 1–5 status) also show on screen. */
export const SHORTCUTS: { group: string; items: Shortcut[] }[] = [
  {
    group: "Anywhere",
    items: [
      { keys: ["⌘", "K"], label: "Command palette (Ctrl K on Windows and Linux)" },
      { keys: ["/"], label: "Focus Trade in the search box" },
      { keys: ["?"], label: "This list" },
      { keys: ["⌘", "⇧", "L"], label: "Switch between light and dark" },
    ],
  },
  {
    group: "Search and plan",
    items: [
      { keys: ["↵"], label: "Plan the search" },
      { keys: ["⌘", "↵"], label: "Start the run" },
    ],
  },
  {
    group: "Run",
    items: [
      { keys: ["v"], label: "Switch between Map and Table" },
      { keys: ["f"], label: "Focus the filters" },
      { keys: ["j"], label: "Next lead (the map follows)" },
      { keys: ["k"], label: "Previous lead" },
      { keys: ["↵"], label: "Open the place card" },
      { keys: ["Esc"], label: "Close the place card" },
      { keys: ["x"], label: "Select the lead" },
      { keys: ["⇧", "click"], label: "Select a range" },
      { keys: ["1", "–", "5"], label: "New, Contacted, Meeting, Won, Lost, for the lead or the selection" },
      { keys: ["n"], label: "Focus the note" },
      { keys: ["e"], label: "Export in the default format" },
      { keys: ["⌘", "Z"], label: "Undo the last status change" },
    ],
  },
];
