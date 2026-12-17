// Runs Auth.js on each page/API request so an expiring Strava token is
// refreshed once here and the new session cookie is written back to the
// browser. (Server components and route handlers can't set cookies, so
// without this every request would refresh again.)
export { auth as middleware } from "@/auth";

export const config = {
  // auth.ts imports Prisma, which needs the Node.js runtime rather than Edge.
  runtime: "nodejs",
  matcher: [
    "/((?!api/auth|_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|gif|svg|webp|ico)$).*)",
  ],
};
