import type { NextRequest } from "next/server";
import { handlers } from "@/auth";

export const { POST } = handlers;

// The Strava access token is kept in the encrypted session cookie for
// server-side use only. `/api/auth/session` is the one place the session is
// serialised to the browser, so strip the token there.
export async function GET(req: NextRequest) {
  const res = await handlers.GET(req);
  if (!req.nextUrl.pathname.endsWith("/session") || !res.ok) return res;

  const body = await res.json();
  if (body && typeof body === "object") {
    delete body.accessToken;
  }

  const headers = new Headers(res.headers);
  headers.delete("content-length");
  return new Response(JSON.stringify(body), { status: res.status, headers });
}
