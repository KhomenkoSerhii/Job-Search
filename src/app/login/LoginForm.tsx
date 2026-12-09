"use client";

import { useState, type FormEvent } from "react";
import { Eye, LockKeyhole } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { safeNext } from "@/lib/app-gate";

export function LoginForm({ notice }: { notice?: string }) {
  const [secret, setSecret] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError("");
    try {
      const r = await fetch("/api/direct/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ secret }),
      });
      if (!r.ok) {
        const body = (await r.json().catch(() => ({}))) as { error?: string };
        setError(body.error ?? `HTTP ${r.status}`);
        return;
      }
      // A full load, so the app starts fresh with the new cookie.
      window.location.replace(safeNext(new URLSearchParams(window.location.search).get("next")));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setPending(false);
    }
  }

  async function enterGuest() {
    setPending(true);
    setError("");
    try {
      const r = await fetch("/api/guest", { method: "POST" });
      if (!r.ok) {
        // 429: this IP address or device has had its 10 minutes today.
        const body = (await r.json().catch(() => ({}))) as { error?: string };
        setError(body.error ?? `HTTP ${r.status}`);
        return;
      }
      window.location.replace(safeNext(new URLSearchParams(window.location.search).get("next")));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="panel w-full max-w-sm rounded-[14px] p-6" aria-labelledby="login-title">
      <div className="mb-4 flex items-center gap-2">
        <LockKeyhole size={18} aria-hidden />
        <h1 id="login-title" className="text-lg font-semibold">Job Search Builder</h1>
      </div>
      {notice ? <p role="status" className="mb-4 rounded-lg border border-amber-500/50 bg-amber-400/12 px-3 py-2 text-sm">{notice}</p> : null}
      <label className="block text-sm font-medium" htmlFor="login-secret">Ключ доступу</label>
      <Input
        id="login-secret"
        className="mt-1.5"
        type="password"
        autoComplete="current-password"
        autoFocus
        value={secret}
        onChange={(e) => setSecret(e.target.value)}
      />
      {error ? <p role="alert" className="mt-2 text-sm text-red-500">{error}</p> : null}
      <Button type="submit" className="mt-4 w-full" disabled={pending || !secret}>
        {pending ? "Перевіряємо…" : "Увійти"}
      </Button>
      <div className="my-4 flex items-center gap-3 text-xs text-(--muted)" aria-hidden><span className="h-px flex-1 bg-(--border)" />або<span className="h-px flex-1 bg-(--border)" /></div>
      <Button type="button" variant="outline" className="w-full" onClick={() => void enterGuest()} disabled={pending}>
        <Eye size={15} aria-hidden /> Увійти як гість
      </Button>
      <p className="mt-2 text-center text-xs leading-5 text-(--muted)">10 хвилин перегляду справжніх вакансій, раз на добу. Твої позначки лишаються лише в цьому браузері.</p>
    </form>
  );
}
