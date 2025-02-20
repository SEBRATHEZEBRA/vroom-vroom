import NextAuth from "next-auth";
import Strava from "next-auth/providers/strava";

// TODO: Add token refresh logic
export const { handlers, signIn, signOut, auth } = NextAuth({
  providers: [Strava({
    authorization: {
      url: "https://www.strava.com/oauth/authorize",
      params: {
        scope: "activity:read_all,profile:read_all",
        approval_prompt: "force",
        response_type: "code",
      },
    },
    token: "https://www.strava.com/oauth/token",
  })],
  // debug: true,
  useSecureCookies: false,
  callbacks: {
    async jwt({ token, account, profile }) {
      if (account) {
        token.accessToken = account.access_token;
        token.refreshToken = account.refresh_token;
        token.expires_at = account.expires_at;
        token.userId = profile?.id;
      }
      return token;
    },
    async session({ session, token }) {
      session.accessToken = token.accessToken as string;
      session.user.id = token.userId as string;
      return session;
    },
  }
})