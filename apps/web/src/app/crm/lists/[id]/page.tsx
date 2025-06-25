import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ListDetail } from "@/components/lists/list-detail";

export const metadata: Metadata = { title: "List" };

export default async function ListPage({ params }: PageProps<"/crm/lists/[id]">) {
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id < 1) notFound();
  return <ListDetail id={id} />;
}
