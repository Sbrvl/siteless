import type { components } from "@/lib/api/schema";
import type { Stage } from "@/components/ui/status-tag";

export type CrmLead = components["schemas"]["CrmLead"];
export type LeadSort =
  "name" | "category" | "city" | "status" | "rating" | "phone" | "activity" | "follow_up";

/** The leads table's view, all of it in the URL so reload, links and back keep it. */
export type LeadsQuery = {
  q: string;
  status: Stage | null;
  list: number | null;
  trade: string | null;
  sort: LeadSort;
  desc: boolean;
};

const STAGE_ORDER: readonly Stage[] = ["new", "contacted", "meeting", "won", "lost"];
const SORTS: readonly LeadSort[] = [
  "name",
  "category",
  "city",
  "status",
  "rating",
  "phone",
  "activity",
  "follow_up",
];
/** Most recent activity first: what you worked last is what you look for first. */
export const DEFAULT_SORT: { sort: LeadSort; desc: boolean } = { sort: "activity", desc: true };

export function readLeadsQuery(params: URLSearchParams): LeadsQuery {
  const status = params.get("status") ?? "";
  const list = Number(params.get("list"));
  const sort = params.get("sort") ?? "";
  const known = SORTS.includes(sort as LeadSort);
  return {
    q: params.get("q") ?? "",
    status: STAGE_ORDER.includes(status as Stage) ? (status as Stage) : null,
    list: Number.isSafeInteger(list) && list > 0 ? list : null,
    trade: params.get("trade") || null,
    sort: known ? (sort as LeadSort) : DEFAULT_SORT.sort,
    desc: known ? params.get("dir") === "desc" : DEFAULT_SORT.desc,
  };
}

/** The query as a search string, defaults left out so a plain /crm/leads stays plain. */
export function leadsSearch(query: LeadsQuery): string {
  const params = new URLSearchParams();
  if (query.q.trim()) params.set("q", query.q.trim());
  if (query.status) params.set("status", query.status);
  if (query.list) params.set("list", String(query.list));
  if (query.trade) params.set("trade", query.trade);
  if (query.sort !== DEFAULT_SORT.sort || query.desc !== DEFAULT_SORT.desc) {
    params.set("sort", query.sort);
    params.set("dir", query.desc ? "desc" : "asc");
  }
  const search = params.toString();
  return search ? `?${search}` : "";
}

const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

const haystack = (lead: CrmLead) =>
  fold([lead.name, lead.address, lead.city, lead.category, lead.phone ?? "", lead.note].join(" "));

/** The value a column sorts by; null always sorts last, whichever the direction. */
function sortValue(lead: CrmLead, sort: LeadSort): string | number | null {
  switch (sort) {
    case "name":
      return fold(lead.name);
    case "category":
      return lead.category;
    case "city":
      return fold(lead.city) || null;
    case "status":
      return STAGE_ORDER.indexOf(lead.status);
    case "rating":
      return lead.rating;
    case "phone":
      return lead.phone_display ?? lead.phone;
    case "activity":
      return lead.last_activity_at ?? lead.crm_added_at ?? null;
    case "follow_up":
      return lead.follow_up_at;
  }
}

function compare(a: string | number | null, b: string | number | null, desc: boolean): number {
  if (a === b) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  const order = a < b ? -1 : 1;
  return desc ? -order : order;
}

/** The leads the query shows, in its order; ties keep the API's order (newest added first). */
export function visibleLeads(leads: readonly CrmLead[], query: LeadsQuery): CrmLead[] {
  const words = fold(query.q).split(/\s+/).filter(Boolean);
  return leads
    .filter(
      (lead) =>
        (!query.status || lead.status === query.status) &&
        (!query.list || lead.list_ids.includes(query.list)) &&
        (!query.trade || lead.category === query.trade) &&
        words.every((word) => haystack(lead).includes(word)),
    )
    .map((lead, index) => ({ lead, index, value: sortValue(lead, query.sort) }))
    .sort((a, b) => compare(a.value, b.value, query.desc) || a.index - b.index)
    .map(({ lead }) => lead);
}

/** The trades among the leads, for the trade filter. */
export const tradesOf = (leads: readonly CrmLead[]) =>
  [...new Set(leads.map((lead) => lead.category))].sort();

/**
 * What Export sends: the selection when there is one, else the rows the table shows; null ids
 * means every place in the CRM, when no filter or search hides any.
 */
export function exportScope(
  all: readonly CrmLead[],
  rows: readonly CrmLead[],
  selected: ReadonlySet<number>,
): { ids: number[] | null; label: string } {
  if (selected.size) return { ids: [...selected], label: `Export ${selected.size}` };
  if (rows.length === all.length) return { ids: null, label: "Export all" };
  return { ids: rows.map((row) => row.id), label: `Export ${rows.length} shown` };
}
