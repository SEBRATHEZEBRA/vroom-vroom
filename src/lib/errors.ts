/**
 * Summarise an error for logging. Strava errors (StravaApiError) carry only
 * the status and path, so the message never includes the bearer token.
 */
export function describeError(err: unknown): string {
  return err instanceof Error ? `${err.name}: ${err.message}` : String(err);
}
