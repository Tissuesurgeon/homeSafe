export type SendFailure = {
  reason: "blocked" | "rejected" | "retry";
  retryAfterMs?: number;
  error: string;
};

/** Decides what to do about a failed send. When in doubt, try again. */
export function classifySendError(error: unknown): SendFailure {
  const e = error as {
    name?: string; errorCode?: number; message?: string; parameters?: { retry_after?: number };
  };
  if (e?.name !== "TelegramApiError" || typeof e.errorCode !== "number") {
    return { reason: "retry", error: e?.name === "SendTimeoutError" ? "Timed out" : "Could not reach Telegram" };
  }
  const text = `${e.errorCode} ${e.message ?? ""}`.trim();
  if (e.errorCode === 403) return { reason: "blocked", error: text };
  if (e.errorCode === 400) {
    return { reason: /chat not found/i.test(text) ? "blocked" : "rejected", error: text };
  }
  const wait = e.parameters?.retry_after;
  return { reason: "retry", error: text, ...(wait ? { retryAfterMs: wait * 1_000 } : {}) };
}
