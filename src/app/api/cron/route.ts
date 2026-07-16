import { NextResponse } from "next/server";
import type { AtsSource, BoardSource, FilterState, Job, StatusMap } from "@/lib/types";
import { ATS, BOARDS } from "@/lib/fetchers";
import { dedupeJobs, filterReason } from "@/lib/filter";
import { kvEnabled, kvGetJSON, kvSetJSON, urlHash, KV_PREFIX } from "@/lib/kv";
import { getTelegramConfig } from "@/lib/config";
import { userKey, listUserIds } from "@/lib/user";

export const maxDuration = 60;

// Ті самі компанії, що DEFAULT_COMPANIES у референсі (job-search-tool.html),
// без коментарів.
const DEFAULT_CRON_COMPANIES = [
  "ashby:clickup",
  "ashby:linear",
  "ashby:openai",
  "ashby:supabase",
  "ashby:elevenlabs",
  "lever:spotify",
  "lever:palantir",
  "lever:binance",
  "greenhouse:gitlab",
  "greenhouse:duolingo",
  "workable:netguru",
];

const DEFAULT_CRON_BOARDS = ["remotive", "arbeitnow"];

const DEFAULT_CRON_KEYWORDS =
  "frontend, front-end, react, typescript, fullstack, full stack";

const CB_TTL_SEC = 30 * 24 * 60 * 60; // 30 днів
const MAX_CRON_SEEN = 10000;
const MAX_PER_JOB_MESSAGES = 15;

const ATS_KEYS = Object.keys(ATS) as AtsSource[];
const BOARD_KEYS = Object.keys(BOARDS) as BoardSource[];

function parseEnvCompanies(raw: string | undefined): { platform: AtsSource; slug: string }[] {
  const list = raw
    ? raw.split(",").map((s) => s.trim()).filter(Boolean)
    : DEFAULT_CRON_COMPANIES;
  const out: { platform: AtsSource; slug: string }[] = [];
  for (const line of list) {
    const i = line.indexOf(":");
    if (i === -1) continue;
    const platform = line.slice(0, i).trim();
    const slug = line.slice(i + 1).trim();
    if (!slug || !(ATS_KEYS as string[]).includes(platform)) continue;
    out.push({ platform: platform as AtsSource, slug });
  }
  return out;
}

function parseEnvBoards(raw: string | undefined): BoardSource[] {
  const list = raw
    ? raw.split(",").map((s) => s.trim()).filter(Boolean)
    : DEFAULT_CRON_BOARDS;
  return list.filter((b): b is BoardSource => (BOARD_KEYS as string[]).includes(b));
}

interface InlineButton {
  text: string;
  callback_data: string;
}

// jss:cb:{h} тепер зберігає JSON-мапінг {url, uid} (uid може бути null для
// owner) — телеграм-роут читає його, щоб знати, у чий простір писати статус.
interface CallbackMapping {
  url: string;
  uid: string | null;
}

async function sendTelegramMessage(
  token: string,
  chatId: string,
  text: string,
  buttons?: InlineButton[],
): Promise<void> {
  const body: Record<string, unknown> = {
    chat_id: chatId,
    text,
    parse_mode: "HTML",
    disable_web_page_preview: true,
  };
  if (buttons && buttons.length) {
    body.reply_markup = { inline_keyboard: [buttons] };
  }
  await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
}

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// Крон без KV: одне зведене повідомлення (як у фазі 1). Це фолбек-поведінка,
// коли синхронізація не налаштована.
async function sendSummaryMessage(token: string, chatId: string, matched: Job[]): Promise<void> {
  const MAX_LINES = 25;
  const lines = matched.slice(0, MAX_LINES).map(
    (j) =>
      `<a href="${esc(j.url)}">${esc(j.title)}</a> — ${esc(j.company)}` +
      (j.locations.length ? ` (${esc(j.locations.slice(0, 3).join(", "))})` : ""),
  );
  if (matched.length > MAX_LINES) {
    lines.push(`… і ще ${matched.length - MAX_LINES}`);
  }
  const text = `Нові вакансії (${matched.length}):\n${lines.join("\n")}`;
  await sendTelegramMessage(token, chatId, text);
}

// Крон з KV: окреме повідомлення на кожну "нову" вакансію (макс 15) з
// inline-кнопками статусів; callback_data кодує урл через короткий хеш,
// сам урл зберігається в KV (jss:cb:{h}) з TTL 30 днів.
async function sendPerJobMessages(
  token: string,
  chatId: string,
  newJobs: Job[],
  uid: string | null,
): Promise<void> {
  const toSend = newJobs.slice(0, MAX_PER_JOB_MESSAGES);
  for (const job of toSend) {
    const hash = urlHash(job.url);
    try {
      const mapping: CallbackMapping = { url: job.url, uid };
      await kvSetJSON(`${KV_PREFIX}cb:${hash}`, mapping, CB_TTL_SEC);
    } catch {
      // якщо збереження мапінгу не вдалось — все одно шлемо повідомлення,
      // просто кнопки не спрацюють, поки не буде мапінгу.
    }
    const text =
      `<a href="${esc(job.url)}">${esc(job.title)}</a> — ${esc(job.company)}` +
      (job.locations.length ? ` (${esc(job.locations.slice(0, 3).join(", "))})` : "");
    const buttons: InlineButton[] = [
      { text: "⭐ Цікаво", callback_data: `s:star:${hash}` },
      { text: "🙈 Сховати", callback_data: `s:hidden:${hash}` },
      { text: "📨 Відгукнувся", callback_data: `s:applied:${hash}` },
    ];
    try {
      await sendTelegramMessage(token, chatId, text, buttons);
    } catch {
      // одна невдала відправка не має зупиняти інші
    }
  }
  if (newJobs.length > toSend.length) {
    try {
      await sendTelegramMessage(
        token,
        chatId,
        `… і ще ${newJobs.length - toSend.length} нових вакансій (дивись /api/jobs)`,
      );
    } catch {
      // ignore
    }
  }
}

// Слідкує за нагадуваннями (followupAt), незалежно від нових вакансій:
// читає jss:statuses, для прострочених і не rejected/hidden шле нагадування
// і скидає followupAt.
async function sendFollowupReminders(
  token: string,
  chatId: string,
  statusesKey: string,
): Promise<void> {
  const statuses = (await kvGetJSON<StatusMap>(statusesKey)) ?? {};
  const now = Date.now();
  let changed = false;
  for (const [url, entry] of Object.entries(statuses)) {
    if (
      entry.followupAt &&
      entry.followupAt <= now &&
      entry.status !== "rejected" &&
      entry.status !== "hidden"
    ) {
      const label = entry.note ? entry.note : url;
      try {
        await sendTelegramMessage(token, chatId, `⏰ Нагадування: ${esc(label)}`);
      } catch {
        continue;
      }
      statuses[url] = { ...entry, followupAt: null };
      changed = true;
    }
  }
  if (changed) {
    await kvSetJSON(statusesKey, statuses);
  }
}

// Обробляє дайджест/нагадування для одного користувача (owner, коли
// uid === null, або конкретний зареєстрований uid). Помилка тут не має
// зупиняти обробку інших користувачів — виклик обгортається try/catch.
async function processUser(uid: string | null, matched: Job[], kvOn: boolean): Promise<void> {
  const tg = await getTelegramConfig(uid);
  const token = tg?.token;
  const chatId = tg?.chatId;
  if (!token || !chatId) return;

  if (kvOn) {
    const cronSeenKey = userKey(uid, "cron-seen");
    const statusesKey = userKey(uid, "statuses");

    const cronSeen = (await kvGetJSON<string[]>(cronSeenKey)) ?? [];
    const seenSet = new Set(cronSeen);
    const newJobs = matched.filter((j) => !seenSet.has(j.url));

    if (newJobs.length > 0) {
      await sendPerJobMessages(token, chatId, newJobs, uid);
    }

    const updatedSeen = [...new Set([...cronSeen, ...matched.map((j) => j.url)])].slice(
      -MAX_CRON_SEEN,
    );
    await kvSetJSON(cronSeenKey, updatedSeen);

    await sendFollowupReminders(token, chatId, statusesKey);
  } else if (matched.length > 0) {
    await sendSummaryMessage(token, chatId, matched);
  }
}

export async function GET(request: Request): Promise<Response> {
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret) {
    const auth = request.headers.get("authorization");
    if (auth !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
  }

  const companies = parseEnvCompanies(process.env.CRON_COMPANIES);
  const boards = parseEnvBoards(process.env.CRON_BOARDS);
  const keywords = process.env.CRON_KEYWORDS || DEFAULT_CRON_KEYWORDS;

  const jobLists: Job[][] = [];
  const companyResults = await Promise.allSettled(
    companies.map((c) => ATS[c.platform](c.slug)),
  );
  companyResults.forEach((res) => {
    if (res.status === "fulfilled") jobLists.push(res.value);
  });
  const boardResults = await Promise.allSettled(boards.map((b) => BOARDS[b]()));
  boardResults.forEach((res) => {
    if (res.status === "fulfilled") jobLists.push(res.value);
  });

  const jobs = dedupeJobs(jobLists.flat());

  const filters: FilterState = {
    keywords,
    regions: "Ukraine, Poland, Europe, EMEA, Remote",
    days: "2",
    remoteOnly: true,
    searchDesc: false,
  };

  const matched = jobs.filter((j) => filterReason(j, filters) === null);

  // Вакансії відфетчено один раз вище; тепер цикл по користувачах: owner
  // (null) + усі зареєстровані uid з jss:users. Помилка одного користувача
  // (Telegram/KV) не має зупиняти обробку решти.
  const kvOn = kvEnabled();
  const uids: (string | null)[] = [null];
  if (kvOn) {
    uids.push(...(await listUserIds()));
  }

  for (const uid of uids) {
    try {
      await processUser(uid, matched, kvOn);
    } catch {
      // Telegram/KV-помилка одного користувача не має валити відповідь роуту
      // ні обробку інших користувачів.
    }
  }

  return NextResponse.json({ matched });
}
