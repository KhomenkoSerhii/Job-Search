"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Panel, PanelFooter } from "@/components/layout/Panel";
import { Input } from "@/components/ui/input";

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
    <form className="mx-auto max-w-md" onSubmit={submit}>
      <Panel title="DIRECT WATCH" footer={<PanelFooter end={<Button type="submit" disabled={pending || !secret}>Увійти</Button>} />} bodyClassName="space-y-3">
        <label className="block text-sm">
          Секрет власника
          <Input className="mt-1" type="password" autoComplete="current-password" value={secret} onChange={(e) => setSecret(e.target.value)} />
        </label>
        {error ? <p className="text-sm text-red-500" role="alert">{error}</p> : null}
        <p className="text-xs text-(--muted)">Задається змінною DIRECT_OWNER_SECRET на Vercel.</p>
      </Panel>
    </form>
  );
}
