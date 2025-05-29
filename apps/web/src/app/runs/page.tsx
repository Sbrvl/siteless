import type { Metadata } from "next";
import { RunHistory } from "@/components/runs/run-history";

export const metadata: Metadata = { title: "Runs" };

export default function RunsPage() {
  return <RunHistory />;
}
