// ---------------------------------------------------------------------------
// Minimal Strava API client. Errors carry only the status and path, never the
// request headers, so they are safe to log.
// ---------------------------------------------------------------------------

const STRAVA_API = "https://www.strava.com/api/v3";
const REQUEST_TIMEOUT_MS = 10_000;

export class StravaApiError extends Error {
  constructor(
    readonly status: number,
    readonly path: string,
  ) {
    super(`Strava API GET ${path} responded ${status}`);
    this.name = "StravaApiError";
  }
}

export async function stravaGet<T>(
  accessToken: string,
  path: string,
  params: Record<string, string | number> = {},
): Promise<T> {
  const url = new URL(STRAVA_API + path);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, String(value));
  }

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!res.ok) throw new StravaApiError(res.status, path);
  return (await res.json()) as T;
}
