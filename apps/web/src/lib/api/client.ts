import createClient from "openapi-fetch";
import type { components, paths } from "./schema";

type Schemas = components["schemas"];
export type Health = Schemas["Health"];
export type StoredPlan = Schemas["StoredPlan"];
export type Run = Schemas["RunOut"];
export type RunStatus = Schemas["RunStatus"];
export type Lead = Schemas["LeadRow"];
export type Place = Schemas["PlaceRow"];
export type Presence = Schemas["Presence"];
export type PlaceStatus = Schemas["PlaceStatus"];

/** Same-origin client: Next.js rewrites /api/* to the API and adds the token server-side (D10). */
export const api = createClient<paths>({ baseUrl: "/api" });

/** The API's own message for a failed call: FastAPI sends `detail` as a string or a list of errors. */
export function apiErrorMessage(error: unknown, status?: number): string {
  const detail = (error as { detail?: unknown } | undefined)?.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    return detail.map((item: { msg?: string }) => item.msg ?? "Invalid request").join("; ");
  }
  if (status) return `The API answered ${status}. Check that the API and worker are running.`;
  return "Could not reach the API. Start it with `docker compose up` or `make dev`.";
}

/** A failed API call: the API's message, and the HTTP status so a 404 can be told apart. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

/** The most place ids the API takes in one request (PlaceIds, max_length=500 in schemas.py). */
export const MAX_IDS = 500;

/** The ids in slices the API accepts, so a selection of any size goes in several requests. */
export function chunksOf(ids: readonly number[], size = MAX_IDS): number[][] {
  return Array.from({ length: Math.ceil(ids.length / size) }, (_, i) => ids.slice(i * size, (i + 1) * size));
}

/** Unwrap an openapi-fetch result, turning an error body into a thrown ApiError with the API's message. */
export function unwrap<T>({ data, error, response }: { data?: T; error?: unknown; response: Response }): T {
  if (error !== undefined || data === undefined)
    throw new ApiError(apiErrorMessage(error, response.status), response.status);
  return data;
}
