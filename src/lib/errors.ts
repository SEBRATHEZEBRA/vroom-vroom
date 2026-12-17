import { isAxiosError } from "axios";

/**
 * Summarise an error for logging without leaking secrets. Axios errors carry
 * the full request config, including the `Authorization: Bearer` header, so
 * they must never be logged as-is.
 */
export function describeError(err: unknown): string {
  if (isAxiosError(err)) {
    const method = err.config?.method?.toUpperCase() ?? "REQUEST";
    const url = err.config?.url ?? "unknown url";
    const status = err.response?.status ?? err.code ?? "no response";
    return `${method} ${url} -> ${status}: ${err.message}`;
  }
  return err instanceof Error ? err.message : String(err);
}
