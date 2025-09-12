"use client";

import { History, Settings } from "lucide-react";
import { useRouter } from "next/navigation";
import { IconButton } from "@/components/ui/icon-button";
import { WorkspaceSwitch } from "./workspace-switch";

/** Top right over the map: Find or CRM, the runs history and settings. */
export function TopControls({ onRuns }: { onRuns: () => void }) {
  const router = useRouter();
  return (
    <div className="pointer-events-auto flex items-center gap-2">
      <WorkspaceSwitch floating />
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
