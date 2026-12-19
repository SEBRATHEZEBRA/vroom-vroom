import type { NextRequest } from "next/server";
import { handlers } from "@/auth";

// The Strava access token is kept in the encrypted session cookie for
// server-side use only. `/api/auth/session` is where Auth.js serialises the
// session to the browser — via GET (read) and POST (useSession().update()) —
// so strip the token from both.

export async function GET(req: NextRequest) {
  return stripAccessToken(req, await handlers.GET(req));
}

export async function POST(req: NextRequest) {
  return stripAccessToken(req, await handlers.POST(req));
}

async function stripAccessToken(
  req: NextRequest,
  res: Response,
): Promise<Response> {
  if (!req.nextUrl.pathname.endsWith("/session") || !res.ok) return res;

  const body = await res.json();
  if (body && typeof body === "object") {
    delete body.accessToken;
  }

  const headers = new Headers(res.headers);
  headers.delete("content-length");
  return new Response(JSON.stringify(body), { status: res.status, headers });
}
