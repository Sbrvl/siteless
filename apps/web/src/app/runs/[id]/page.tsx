import { redirect } from "next/navigation";
import { runHref } from "@/lib/shell-url";

/** Old run links open the run on the map. */
export default async function RunPage({ params }: PageProps<"/runs/[id]">) {
  redirect(runHref((await params).id));
}
