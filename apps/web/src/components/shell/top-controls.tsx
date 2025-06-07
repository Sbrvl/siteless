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
export function TopControls({ onRuns, tight = false }: { onRuns: () => void; tight?: boolean }) {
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
      {/* On a narrow page bar the run history gives way to the switch; the map screen keeps it. */}
      <span className={tight ? "contents max-[480px]:hidden" : "contents"}>
        <IconButton label="Runs" icon={History} variant="floating" onClick={onRuns} />
      </span>
      <IconButton
        label="Settings"
        icon={Settings}
        variant="floating"
        onClick={() => router.push("/settings")}
      />
    </div>
  );
}
