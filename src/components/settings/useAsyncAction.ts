"use client";

import { useCallback, useState, type ReactNode } from "react";

// Every write in the settings modal had its own `xSaving` boolean, its own
// `xMsg` slot, and its own copy of the same try/catch/finally. Eleven of the
// component's state slots existed only because that block was pasted six times.
// This owns the shape once.
//
// `pending` is the key of the running action rather than a boolean, because some
// panels have several buttons sharing one message area (Save and Test under the
// Telegram fields) and each button still has to show only its own progress.
export function useAsyncAction(fallbackError: string): {
  pending: string | null;
  message: ReactNode;
  setMessage: (message: ReactNode) => void;
  run: (key: string, fn: () => Promise<ReactNode | void>) => Promise<void>;
} {
  const [pending, setPending] = useState<string | null>(null);
  const [message, setMessage] = useState<ReactNode>("");

  // The callback returns what to show on success, or nothing to stay silent.
  const run = useCallback(
    async (key: string, fn: () => Promise<ReactNode | void>) => {
      setPending(key);
      setMessage("");
      try {
        const result = await fn();
        if (result) setMessage(result);
      } catch (e) {
        setMessage((e as Error).message || fallbackError);
      } finally {
        setPending(null);
      }
    },
    [fallbackError],
  );

  return { pending, message, setMessage, run };
}
