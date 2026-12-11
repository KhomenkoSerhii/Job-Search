import { cn } from "@/lib/utils";

const TONE: Record<string, string> = {
  default: "text-foreground",
  accent: "text-(--accent-text)",
  ok: "text-(--ok-strong)",
  warn: "text-(--warn-strong)",
};

export function StatTiles({
  items,
  className,
}: {
  items: { label: React.ReactNode; value: React.ReactNode; tone?: "default" | "accent" | "ok" | "warn" }[];
  className?: string;
}) {
  return (
    <div className={cn("grid grid-cols-2 gap-2 sm:grid-cols-4", className)}>
      {items.map((it, i) => (
        <div key={i} className="rounded-lg border px-3 py-2" style={{ borderColor: "var(--border)", background: "var(--chip)" }}>
          <div className={cn("text-lg font-bold leading-tight", TONE[it.tone ?? "default"])}>{it.value}</div>
          <div className="text-[11px] text-muted-foreground">{it.label}</div>
        </div>
      ))}
    </div>
  );
}
