import { getUserId } from "@/hooks/useUserId";

// Every settings write repeated the same six lines: build the headers with the
// uid, POST JSON, parse, then unwrap `data.error` on a non-2xx. These wrap that
// once and signal failure by throwing, so callers only describe the happy path.

// Carries the server's own message, which the UI shows verbatim. An empty
// message means the response had no `error` field and the caller should fall back
// to its generic wording.
export class SettingsError extends Error {}

export async function getSettings<T>(): Promise<T> {
  const r = await fetch("/api/settings", { headers: { "x-user-id": getUserId() } });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return (await r.json()) as T;
}

export async function postSettings<T>(body: unknown): Promise<T> {
  const r = await fetch("/api/settings", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-user-id": getUserId() },
    body: JSON.stringify(body),
  });
  const data = (await r.json().catch(() => ({}))) as T & { error?: string };
  if (!r.ok) throw new SettingsError(data.error || "");
  return data;
}

export async function sendTelegramTest(): Promise<void> {
  const r = await fetch("/api/telegram/test", {
    method: "POST",
    headers: { "x-user-id": getUserId() },
  });
  const data = (await r.json().catch(() => ({}))) as { error?: string };
  if (!r.ok) throw new SettingsError(data.error || "");
}
