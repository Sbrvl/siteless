import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LeadPage } from "@/components/crm/lead-page";

export const metadata: Metadata = { title: "Lead" };

export default async function LeadRoute({ params }: PageProps<"/crm/leads/[id]">) {
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id < 1) notFound();
  return <LeadPage id={id} />;
}
