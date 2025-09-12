import type { Metadata } from "next";
import { FollowUpsView } from "@/components/crm/follow-ups-view";

export const metadata: Metadata = { title: "Follow-ups" };

export default function FollowUpsPage() {
  return <FollowUpsView />;
}
