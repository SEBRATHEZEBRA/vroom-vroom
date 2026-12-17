import NextAuth from "next-auth";
import Strava from "next-auth/providers/strava";
import { prisma, isDbAvailable, markDbFailed } from "@/lib/db";
import { describeError } from "@/lib/errors";

interface RefreshedTokens {
  accessToken: string;
  refreshToken: string;
  expires_at: number;
}

// Refreshes keyed by the refresh token being exchanged, so concurrent requests
// for the same user share one Strava call, and one user's result can never be
// handed to another user. Completed results are kept briefly because a request
// whose middleware just refreshed still carries the old cookie into the route
// handler, which would otherwise refresh a second time.
const refreshes = new Map<string, Promise<RefreshedTokens>>();
const REFRESH_REUSE_MS = 60_000;

function refreshOnce(refreshToken: string): Promise<RefreshedTokens> {
  const existing = refreshes.get(refreshToken);
  if (existing) return existing;

  const promise = refreshStravaToken(refreshToken);
  refreshes.set(refreshToken, promise);
  promise.then(
    () => {
      setTimeout(() => refreshes.delete(refreshToken), REFRESH_REUSE_MS).unref?.();
    },
    () => refreshes.delete(refreshToken),
  );
  return promise;
}

async function refreshStravaToken(
  refreshToken: string,
): Promise<RefreshedTokens> {
  const response = await fetch("https://www.strava.com/oauth/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.AUTH_STRAVA_ID!,
      client_secret: process.env.AUTH_STRAVA_SECRET!,
      grant_type: "refresh_token",
      refresh_token: refreshToken,
    }),
  });

  const data = await response.json();

  if (!response.ok) {
    console.error("Strava token refresh failed:", data);
    throw new Error("Failed to refresh Strava token");
  }

  return {
    accessToken: data.access_token as string,
    refreshToken: (data.refresh_token as string) ?? refreshToken,
    expires_at: data.expires_at as number,
  };
}

export const { handlers, signIn, signOut, auth } = NextAuth({
  providers: [
    {
      ...Strava({
        authorization: {
          url: "https://www.strava.com/oauth/authorize",
          params: {
            scope: "activity:read_all,profile:read_all",
            approval_prompt: "force",
            response_type: "code",
          },
        },
        token: "https://www.strava.com/oauth/token",
      }),
      checks: ["state"],
    },
  ],
  callbacks: {
    async jwt({ token, account, profile }) {
      // Fresh sign-in: store initial token data and resolve the DB user.
      // The user row is created here rather than in events.signIn, because
      // this callback runs first and needs the DB id.
      if (account) {
        const stravaId = profile?.id ? Number(profile.id) : undefined;
        token.accessToken = account.access_token;
        token.refreshToken = account.refresh_token;
        token.expires_at = account.expires_at;
        token.stravaId = stravaId;
        token.error = undefined;
        token.userId = undefined;

        if (stravaId && profile) {
          token.userId = await upsertUser(stravaId, profile);
        }

        // Fall back to the Strava id so the session stays valid when the DB is
        // down; the migration below upgrades it to a DB id once it's back.
        if (!token.userId && stravaId) {
          token.userId = String(stravaId);
        }

        return token;
      }

      // Older tokens (or a sign-in while the DB was down) hold the numeric
      // Strava id instead of the DB id: resolve it now.
      if (!token.userId || /^\d+$/.test(String(token.userId))) {
        const stravaId = Number(token.userId ?? token.stravaId);
        if (stravaId) {
          token.userId = (await upsertUser(stravaId)) ?? token.userId;
        }
      }

      // No refresh token means we can't refresh — force re-auth
      if (!token.refreshToken) {
        return { ...token, error: "RefreshTokenError" };
      }

      // Return existing token if it hasn't expired yet (with 5-minute buffer)
      if (
        typeof token.expires_at === "number" &&
        Date.now() / 1000 < token.expires_at - 300
      ) {
        return token;
      }

      // Token has expired or is about to — refresh (deduplicated per token)
      try {
        const refreshed = await refreshOnce(token.refreshToken);
        return { ...token, ...refreshed, error: undefined };
      } catch (err) {
        console.error("Token refresh failed:", describeError(err));
        return { ...token, error: "RefreshTokenError" };
      }
    },
    async session({ session, token }) {
      // accessToken is for server-side use; the /api/auth/session route
      // strips it before the session reaches the browser.
      session.accessToken = token.accessToken;
      session.user.id = token.userId ?? "";
      session.error = token.error;
      return session;
    },
  },
});

/**
 * Create or update the user row for a Strava athlete and return its DB id.
 * Returns undefined when the DB is unavailable, which is non-fatal.
 */
async function upsertUser(
  stravaId: number,
  profile?: Record<string, unknown>,
): Promise<string | undefined> {
  if (!isDbAvailable()) return undefined;

  const details = profile
    ? {
        firstName: typeof profile.firstname === "string" ? profile.firstname : null,
        lastName: typeof profile.lastname === "string" ? profile.lastname : null,
        // Strava's athlete object calls the image URL "profile"
        profileImage: typeof profile.profile === "string" ? profile.profile : null,
      }
    : {};

  try {
    const user = await prisma.user.upsert({
      where: { stravaId },
      update: details,
      create: { stravaId, ...details },
      select: { id: true },
    });
    return user.id;
  } catch (err) {
    markDbFailed();
    console.warn("DB unavailable, userId not resolved:", describeError(err));
    return undefined;
  }
}
