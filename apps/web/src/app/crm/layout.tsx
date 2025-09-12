import { CrmShell } from "@/components/crm/crm-shell";

export default function CrmLayout({ children }: LayoutProps<"/crm">) {
  return <CrmShell>{children}</CrmShell>;
}
