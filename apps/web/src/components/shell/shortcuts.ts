export type Shortcut = { keys: string[]; label: string };

export const SHORTCUTS: { group: string; items: Shortcut[] }[] = [
  {
    group: "Anywhere",
    items: [
      { keys: ["⌘", "K"], label: "Open the command palette (Ctrl K on Windows and Linux)" },
      { keys: ["/"], label: "Focus the search bar" },
      { keys: ["?"], label: "Show this list" },
      { keys: ["⌘", "⇧", "L"], label: "Switch between light and dark" },
    ],
  },
  {
    group: "Search bar",
    items: [
      { keys: ["Tab"], label: "Next segment: Niche, Where, Filters" },
      { keys: ["⇧", "Tab"], label: "Previous segment" },
      { keys: ["Enter"], label: "Search" },
      { keys: ["Esc"], label: "Close filters or leave the bar" },
    ],
  },
];
