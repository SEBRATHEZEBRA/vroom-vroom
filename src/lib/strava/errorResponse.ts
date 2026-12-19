import { NextResponse } from "next/server";
import { StravaApiError } from "@/lib/strava/client";

/**
 * Turn a Strava failure into the response a route should send, or null if
 * the error didn't come from Strava. Outages aren't "not found": they are
 * reported as upstream failures.
 */
export function stravaErrorResponse(error: unknown): NextResponse | null {
  if (!(error instanceof StravaApiError)) return null;
  if (error.status === 401) {
    // Token revoked or invalid on Strava's side: the user must sign in again
    return NextResponse.json(
      { error: "Strava authorization expired, sign in again" },
      { status: 401 },
    );
  }
  const rateLimited = error.status === 429;
  return NextResponse.json(
    {
      error: rateLimited
        ? "Strava rate limit reached, try again shortly"
        : "Strava is unavailable, try again shortly",
    },
    { status: rateLimited ? 503 : 502 },
  );
}
