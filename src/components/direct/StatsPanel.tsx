"use client";

import { BarChart3 } from "lucide-react";
import { Panel } from "@/components/layout/Panel";
import { StatTiles } from "@/components/layout/StatTiles";
import { TileSkeletons } from "@/components/ui/skeletons";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { boardCounts } from "@/lib/direct/board-stats";
import type { TickSums } from "@/lib/direct/stats";
import type { StatusMap } from "@/lib/types";
import { ScannerHealth } from "./ScannerHealth";
import { StatsCharts } from "./StatsCharts";
import { useStats } from "./useStats";

const KEY_STATUS = "jobSearchBuilder.status.v1";
const n = (value: number | undefined) => (value ?? 0).toLocaleString("uk-UA");

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h3 className="mb-2 text-sm font-semibold">{title}</h3>
      {children}
    </div>
  );
}

function todayText(today: Partial<Record<"main" | "startups", TickSums>>): string {
  const lanes = [today.main, today.startups].filter((t): t is TickSums => !!t);
  if (!lanes.length) return "Сьогодні перевірок ще не було.";
  const sum = (key: keyof TickSums) => lanes.reduce((total, t) => total + t[key], 0);
  return `Сьогодні: ${n(sum("checked"))} перевірок джерел за ${n(sum("ticks"))} тіків, помилок ${n(sum("errors"))}, нових збігів ${n(sum("newJobs"))}.`;
}

/** «Статистика»: companies, vacancies and the owner's work with them (GET /api/direct/stats + the Board). */
export function StatsPanel() {
  const stats = useStats();
  const [statusMap] = useLocalStorage<StatusMap>(KEY_STATUS, {});
  const board = boardCounts(statusMap);
  const now = stats.data?.now;

  return (
    <Panel title="Статистика" icon={<BarChart3 size={15} />} bodyClassName="space-y-5">
      {!now ? (
        stats.error ? <p role="status" className="text-sm">Статистика недоступна: {stats.error.message}</p> : <TileSkeletons count={4} />
      ) : (
        <>
          <Group title="Компанії">
            <StatTiles items={[
              { value: n(now.sources.ok), label: "читаються", tone: "ok" },
              { value: n(now.sources.error), label: "з помилками", tone: now.sources.error ? "warn" : "default" },
              { value: n(now.sources.active30d), label: "з новими вакансіями за 30 днів" },
              { value: n(now.sources.startups), label: "стартапів" },
            ]} />
          </Group>
          <Group title="Вакансії">
            <StatTiles items={[
              { value: n(now.jobs.found1d), label: "знайдено за добу" },
              { value: n(now.jobs.found7d), label: "за тиждень" },
              { value: n(now.jobs.found30d), label: "за 30 днів" },
              { value: n(now.jobs.matches1d), label: "нових збігів за добу", tone: "accent" },
              { value: n(now.jobs.matches), label: "збігів відкрито", tone: "accent" },
              { value: n(now.jobs.openToUa), label: "збігів для України / Європи" },
              { value: n(now.jobs.aiNative), label: "AI-native" },
              { value: n(now.jobs.reviews), label: "на перевірку" },
            ]} />
          </Group>
          <Group title="Моя робота">
            <StatTiles items={[
              { value: n(now.jobs.viewed), label: "переглянуто" },
              { value: n(board.inBoard), label: "у Борді" },
              { value: n(board.applied), label: "подано", tone: "ok" },
              { value: n(board.interviews), label: "співбесід і оферів", tone: board.interviews ? "ok" : "default" },
            ]} />
          </Group>
          <p className="text-xs text-(--muted)">{todayText(now.today)} Доба рахується за київським часом; знімок цифр зберігається щогодини.</p>
          <Group title="По днях, 30 днів">
            <StatsCharts report={stats.data!} />
          </Group>
          <Group title="Сканер">
            <ScannerHealth report={stats.data!} />
          </Group>
        </>
      )}
    </Panel>
  );
}
