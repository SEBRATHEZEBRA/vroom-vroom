import { PrismaClient } from "@prisma/client";

// ---------------------------------------------------------------------------
// Singleton PrismaClient — avoids multiple instances in development (hot reload)
// Adds a 5-second connect timeout so DB outages fail fast instead of hanging.
// ---------------------------------------------------------------------------

function buildDatabaseUrl() {
  const url = process.env.DATABASE_URL ?? "";
  if (!url) return url;
  const sep = url.includes("?") ? "&" : "?";
  return `${url}${sep}connect_timeout=5`;
}

const globalForPrisma = globalThis as unknown as { prisma: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
    datasources: { db: { url: buildDatabaseUrl() } },
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

// ---------------------------------------------------------------------------
// Circuit breaker — once the DB fails, skip all further calls for 30 seconds
// so a single outage doesn't cause N sequential timeouts per request.
// ---------------------------------------------------------------------------

const CIRCUIT_RESET_MS = 30_000;
let circuitOpen = false;
let circuitOpenedAt = 0;

export function isDbAvailable(): boolean {
  if (!circuitOpen) return true;
  if (Date.now() - circuitOpenedAt > CIRCUIT_RESET_MS) {
    circuitOpen = false;
    return true;
  }
  return false;
}

export function markDbFailed(): void {
  if (!circuitOpen) {
    circuitOpen = true;
    circuitOpenedAt = Date.now();
  }
}
