"use client";

import { Bookmark, History, KanbanSquare, Map as MapIcon, Settings } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { IconButton } from "@/components/ui/icon-button";
import { Segmented } from "@/components/ui/segmented";

type View = "/" | "/pipeline" | "/lists";

const VIEWS = [
  { value: "/", label: "Map", icon: MapIcon },
  { value: "/pipeline", label: "Pipeline", icon: KanbanSquare },
  { value: "/lists", label: "Lists", icon: Bookmark },
] as const;

export const viewOf = (pathname: string): View =>
  pathname.startsWith("/pipeline") ? "/pipeline" : pathname.startsWith("/lists") ? "/lists" : "/";

/** Top right over the map: the view switch, the runs history and settings. */
export function TopControls({ onRuns }: { onRuns: () => void }) {
  const router = useRouter();
  const pathname = usePathname();
  return (
    <div className="pointer-events-auto flex items-center gap-2">
      <Segmented<View>
        label="View"
        options={VIEWS}
        value={viewOf(pathname)}
        onValueChange={(view) => router.push(view)}
      />
      <IconButton label="Runs" icon={History} variant="floating" onClick={onRuns} />
      <IconButton
        label="Settings"
        icon={Settings}
        variant="floating"
        onClick={() => router.push("/settings")}
      />
    </div>
  );
}
