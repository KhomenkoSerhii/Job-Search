"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const panel = "rounded-xl border border-(--border) bg-(--card) p-5";

export function DirectLogin({ onLogin, error }: { onLogin: (secret: string) => Promise<boolean>; error: string }) {
  const [secret, setSecret] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    try {
      await onLogin(secret);
    } finally {
      setPending(false);
    }
  }

  return (
    <form className={`${panel} mx-auto max-w-md space-y-3`} onSubmit={submit}>
      <label className="block text-sm">
        Секрет власника
        <Input className="mt-1" type="password" autoComplete="current-password" value={secret} onChange={(e) => setSecret(e.target.value)} />
      </label>
      {error ? <p className="text-sm text-red-500" role="alert">{error}</p> : null}
      <Button type="submit" disabled={pending || !secret}>Увійти</Button>
      <p className="text-xs text-(--muted)">Задається змінною DIRECT_OWNER_SECRET на Vercel.</p>
    </form>
  );
}
