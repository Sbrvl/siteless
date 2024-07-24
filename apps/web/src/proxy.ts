import { NextResponse, type NextRequest } from "next/server";

/**
 * Adds the API token to requests the /api rewrite forwards (decision D10). It runs on the server,
 * so the token never reaches the browser, and EventSource, which cannot set headers, still works.
 */
export function proxy(request: NextRequest) {
  const token = process.env.API_TOKEN;
  if (!token) return NextResponse.next();
  const headers = new Headers(request.headers);
  headers.set("Authorization", `Bearer ${token}`);
  return NextResponse.next({ request: { headers } });
}

export const config = { matcher: "/api/:path*" };
