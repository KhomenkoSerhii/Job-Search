"use client";

import { Panel } from "@/components/layout/Panel";
import type { TickLogEntry } from "@/lib/direct/types";

const laneLabel = { main: "Компанії", startups: "Стартапи" } as const;

export function TickLog({ ticks }: { ticks: TickLogEntry[] }) {
  if (!ticks.length) return null;
  return (
    <Panel title="Журнал перевірок" collapsible defaultOpen={false} count={ticks.length}>
    <div className="overflow-x-auto">
      <table className="w-full text-left text-xs">
        <thead className="text-(--muted)">
          <tr>
            <th className="py-1 pr-3 font-medium">Час</th>
            <th className="py-1 pr-3 font-medium">Черга</th>
            <th className="py-1 pr-3 font-medium">Перевірено</th>
            <th className="py-1 pr-3 font-medium">Помилки</th>
            <th className="py-1 pr-3 font-medium">Нові збіги</th>
            <th className="py-1 font-medium">Тривалість</th>
          </tr>
        </thead>
        <tbody>
          {ticks.map((t, i) => (
            <tr key={`${t.at ?? ""}-${t.lane}-${i}`} className="border-t border-(--border)/60">
              <td className="py-1 pr-3">{t.at ? new Date(t.at).toLocaleString("uk-UA") : "—"}</td>
              <td className="py-1 pr-3">{laneLabel[t.lane]}</td>
              <td className="py-1 pr-3 font-mono">{t.checked}</td>
              <td className="py-1 pr-3 font-mono">{t.errors}</td>
              <td className="py-1 pr-3 font-mono">{t.newJobs}</td>
              <td className="py-1 font-mono">{(t.durationMs / 1000).toFixed(1)} с</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    </Panel>
  );
}
