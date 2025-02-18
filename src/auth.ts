import NextAuth from "next-auth";
import Strava from "next-auth/providers/strava";
 
export const { handlers, signIn, signOut, auth } = NextAuth({
  providers: [Strava],
  // debug: true,
  useSecureCookies: false,
  callbacks: {
    async jwt({ token, account, profile }) {
      if (account) {
        token.accessToken = account.access_token;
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