import type { Session } from "next-auth";
import { auth } from "@/auth";

export interface StravaSession {
  userId: string;
  accessToken: string;
}

/** A session is usable only if it has a user and a Strava token that refreshed cleanly. */
export function isValidSession(session: Session | null): session is Session {
  return Boolean(session?.user?.id && session.accessToken && !session.error);
}

/**
 * Resolve the signed-in user's id and Strava access token once per request.
 * Returns null when signed out or when the token could not be refreshed.
 */
export async function getStravaSession(): Promise<StravaSession | null> {
  const session = await auth();
  if (!isValidSession(session)) return null;
  return { userId: session.user.id, accessToken: session.accessToken! };
}
