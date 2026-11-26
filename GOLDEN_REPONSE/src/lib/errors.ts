/** Turn thrown values into a message a user can act on. */
export function friendlyError(err: unknown, fallback: string): string {
  const msg = err instanceof Error ? err.message : typeof err === "string" ? err : "";
  if (!msg) return fallback;
  if (/failed to fetch|networkerror|load failed|network request failed/i.test(msg))
    return "Couldn't reach the server. Check your connection and try again.";
  if (/unauthorized|jwt|token/i.test(msg)) return "Your session expired. Sign in again and retry.";
  if (/timeout|timed out|aborted/i.test(msg)) return "The request took too long. Please try again.";
  return msg;
}
