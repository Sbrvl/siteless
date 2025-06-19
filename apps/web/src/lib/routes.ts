/** Where things live: Find is the map at `/`, the CRM is under `/crm` (D26). */
export const CRM = {
  leads: "/crm/leads",
  pipeline: "/crm/pipeline",
  lists: "/crm/lists",
  followUps: "/crm/follow-ups",
} as const;

export const leadHref = (id: number) => `${CRM.leads}/${id}`;
export const listHref = (id: number) => `${CRM.lists}/${id}`;
/** The place on the Find map, with its card open. */
export const findPlaceHref = (id: number) => `/?place=${id}`;
