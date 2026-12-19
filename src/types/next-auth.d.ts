import type { DefaultSession } from "next-auth";
import "next-auth/jwt";

type AuthError = "RefreshTokenError";

declare module "next-auth" {
  interface Session {
    /** Strava access token. Server-side only: stripped from /api/auth/session. */
    accessToken?: string;
    error?: AuthError;
    user: {
      /** DB user id (cuid), or the Strava id while the DB is unreachable. */
      id: string;
    } & DefaultSession["user"];
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    accessToken?: string;
    refreshToken?: string;
    /** Unix seconds when the Strava access token expires. */
    expires_at?: number;
    stravaId?: number;
    userId?: string;
    error?: AuthError;
  }
}
