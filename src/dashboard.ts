export type ConnectionState = "ansluten" | "frånkopplad" | "okänd";
export type Notice = { kind: "success" | "error"; text: string };

export function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Ett oväntat fel uppstod. Försök igen.";
}

export function checkErrors(errors: readonly { message: string }[] | null | undefined): void {
  if (errors?.length) throw new Error(errors.map((error) => error.message).join(" "));
}

export function connectionState(status: string | null | undefined): ConnectionState {
  if (status === "connected") return "ansluten";
  if (status === "disconnected") return "frånkopplad";
  return "okänd";
}

export function shadowIntervalMs(value: unknown): number | null {
  try {
    const parsed = typeof value === "string" ? JSON.parse(value) : value;
    if (!parsed || typeof parsed !== "object" || !("sendInterval" in parsed)) return null;
    const interval = (parsed as { sendInterval?: unknown }).sendInterval;
    return typeof interval === "number" && Number.isFinite(interval) && interval > 0 ? interval : null;
  } catch {
    return null;
  }
}

export function parseIntervalSeconds(value: string): number | null {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const seconds = Number(trimmed);
  return Number.isSafeInteger(seconds) && seconds >= 1 && seconds <= 3600 ? seconds : null;
}

export function formatTimestamp(timestamp: string | null | undefined): string {
  if (!timestamp) return "Ingen telemetri ännu";
  const date = new Date(Number(timestamp));
  return Number.isNaN(date.getTime()) ? "Okänd tid" : date.toLocaleString("sv-SE", { dateStyle: "medium", timeStyle: "medium" });
}
