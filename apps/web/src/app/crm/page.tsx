import { redirect } from "next/navigation";
import { CRM } from "@/lib/routes";

export default function CrmPage() {
  redirect(CRM.leads);
}
