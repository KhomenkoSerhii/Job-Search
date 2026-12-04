// Pieces of a vacancy shown both in the Inbox detail panel and in a Board card's dialog.
import { FLAG_LABELS } from "@/lib/direct/flags";
import type { DirectMatch, JobFlag, JobRole, Salary, Seniority, DirectJob } from "@/lib/direct/types";
import { salaryText } from "./labels";
import { MatchScore } from "./MatchScore";

const ROLE_LABEL = { frontend: "Frontend", fullstack: "Fullstack", backend: "Backend", mobile: "Mobile", general: "Software" } as const;
const LEVEL_LABEL = { junior: "Junior", mid: "Middle", senior: "Senior", lead: "Lead" } as const;
const REMOTE_LABEL = { remote: "Remote", hybrid: "Гібрид", office: "Офіс", unknown: "Формат не вказано" } as const;
const CHIP = "rounded-full bg-(--chip) px-2 py-0.5";

export function JobChips({ remote, role, seniority, openToUa, salary, stack, children }: {
  remote: DirectJob["remote"]; role?: JobRole | null; seniority?: Seniority | null; openToUa?: boolean | null;
  salary?: Salary | null; stack?: string[]; children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap gap-1.5 text-xs">
      {children}
      <span className={CHIP}>{REMOTE_LABEL[remote]}</span>
      {role ? <span className={`${CHIP} font-semibold`}>{ROLE_LABEL[role]}</span> : null}
      {seniority ? <span className={CHIP}>{LEVEL_LABEL[seniority]}</span> : null}
      {openToUa === true ? <span className={CHIP}>🇺🇦/🇪🇺 доступно</span> : null}
      {openToUa === null ? <span className={CHIP}>регіон невідомий</span> : null}
      {salary ? <span className={`${CHIP} font-semibold text-(--ok-strong)`}>{salaryText(salary)}</span> : null}
      {(stack ?? []).map((tech) => <span key={tech} className="rounded-full border border-(--border) px-2 py-0.5">{tech}</span>)}
    </div>
  );
}

export function JobFlags({ flags }: { flags: JobFlag[] }) {
  if (!flags.length) return null;
  return (
    <ul className="mt-4 space-y-1.5">
      {flags.map((f) => (
        <li key={f.kind} className="text-sm"><span className="direct-job-flag">{FLAG_LABELS[f.kind]}</span> <span className="text-(--muted)">{f.evidence}</span></li>
      ))}
    </ul>
  );
}

/** «Чому збіг» for matches and review rows. */
export function MatchWhy({ match }: { match: DirectMatch }) {
  if (match.kind === "skip") return null;
  return (
    <section className="mt-4">
      <h3 className="text-[13px] font-semibold">Чому збіг · <MatchScore score={match.score} /></h3>
      <p className="mt-1 text-sm">{match.reason}</p>
      {match.evidence.map((e, i) => <blockquote key={i} className="mt-2 border-l-2 border-(--accent) pl-3 text-sm text-(--muted)">{e}</blockquote>)}
    </section>
  );
}
