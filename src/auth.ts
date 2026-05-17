import NextAuth from "next-auth";
import Strava from "next-auth/providers/strava";

// Singleton refresh lock — prevents concurrent refresh attempts from racing
let refreshPromise: Promise<Record<string, unknown>> | null = null;

async function refreshStravaToken(token: Record<string, unknown>) {
  const refreshToken = token.refreshToken as string | undefined;

  if (!refreshToken) {
    throw new Error("No refresh token available — user must re-authenticate");
  }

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
    ...token,
    accessToken: data.access_token as string,
    refreshToken: (data.refresh_token as string) ?? refreshToken,
    expires_at: data.expires_at as number,
    error: undefined,
  };
}

async function safeRefresh(
  token: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  // If a refresh is already in-flight, reuse its result
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = refreshStravaToken(token).finally(() => {
    refreshPromise = null;
  });

  return refreshPromise;
}

export const { handlers, signIn, signOut, auth } = NextAuth({
  providers: [
    Strava({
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
  ],
  // debug: true,
  useSecureCookies: false,
  callbacks: {
    async jwt({ token, account, profile }) {
      // Fresh sign-in: store initial token data
      if (account) {
        token.accessToken = account.access_token;
        token.refreshToken = account.refresh_token;
        token.expires_at = account.expires_at;
        token.userId = profile?.id;
        token.error = undefined;
        return token;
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

      // Token has expired or is about to — refresh with lock
      try {
        return await safeRefresh(token);
      } catch (err) {
        console.error("Token refresh failed:", err);
        return { ...token, error: "RefreshTokenError" };
      }
    },
    async session({ session, token }) {
      session.accessToken = token.accessToken as string;
      session.user.id = token.userId as string;
      if (token.error) {
        session.error = token.error as string;
      }
      return session;
    },
  },
});
