// Поділ вкладки Jobs на два робочі простори: 🇺🇦 українські та 🌍 світові.
// Кожен простір вантажить свій список компаній/бордів (стан із суфіксом ключа
// в localStorage), а цей модуль вирішує, чи вакансія належить простору.

import type { Job, Source } from "@/lib/types";

export type Workspace = "ua" | "global";

// Комбінований критерій «українськості» вакансії (узгоджено з користувачем):
// джерело DOU або згадка UA-локації в локації/тайтлі/компанії/описі.
const UA_TEXT =
  /ukrain|kyiv|kiev|lviv|kharkiv|dnipro|odesa|odessa|укра[иї]н|київ|льв[іо]в|харк[іо]в|дніпро|одеса/i;

export function isUkrainianJob(job: Job): boolean {
  // DOU і Djinni — українські борди, їхні вакансії завжди для UA-ринку.
  if (job.source === "dou" || job.source === "djinni") return true;
  return UA_TEXT.test(
    `${job.locations.join(" ")} ${job.title} ${job.company} ${job.description}`,
  );
}

// Вакансії з ATS-компаній належать тому простору, який їх завантажив (кожен
// простір має власний список компаній). Вакансії з бордів класифікуємо за
// вмістом — щоб глобальний борд, доданий у UA-простір, показував лише UA-джоби,
// і навпаки. Так два простори лишаються точними доповненнями.
const COMPANY_SOURCES = new Set<Source>([
  "ashby",
  "lever",
  "greenhouse",
  "smartrecruiters",
  "workable",
  "bamboohr",
  "workday",
]);

export function belongsToWorkspace(job: Job, ws: Workspace): boolean {
  if (COMPANY_SOURCES.has(job.source)) return true;
  return ws === "ua" ? isUkrainianJob(job) : !isUkrainianJob(job);
}
