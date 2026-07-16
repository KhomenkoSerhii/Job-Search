# Job Search Next — фаза 2: синхронізація, Telegram-бот, AI-скоринг, статистика

Розширення проєкту `/Users/serhiikh/Desktop/JobSearch/job-search-next` (Next 16, App Router,
TS strict, Tailwind v4, vitest). Базова спека — `SPEC.md`. Це доповнення описує 8 нових фіч.
`src/lib/types.ts` УЖЕ оновлено (див. нижче) — не редагувати, лише імпортувати.

## Оновлені типи (готово, контракт)

```ts
export interface Job { ...як було...; salary?: string | null }
export interface JobStatusEntry {
  status: JobStatus; ts: number; note?: string; followupAt?: number | null;
}
export type StatusMap = Record<string, JobStatusEntry>; // key = job.url
export interface FilterState { ...як було...; withSalary?: boolean }
export interface AiScore { url: string; score: number; verdict: string }
export interface SyncState { statuses: StatusMap; seen: string[]; updatedAt: number }
export type BoardSource = ... | "dou";  // додано dou
```

## Зони відповідальності

- **Агент A (сервер):** `src/lib/kv.ts`, `src/lib/fetchers/*` (зміни: ashby, remotive; новий dou.ts + index.ts),
  `src/lib/filter.ts` (+тести), `src/config/profile.ts`, `src/app/api/{state,telegram,ai-score}/route.ts`,
  зміни `src/app/api/cron/route.ts`, `src/middleware.ts`, `.env.example`, README, `package.json`
  (додати `@anthropic-ai/sdk`).
- **Агент B (клієнт):** `src/hooks/*`, `src/components/*`, `src/app/page.tsx`. НЕ чіпати зони агента A.

---

## A1. KV-сховище (`src/lib/kv.ts`)

Vercel KV / Upstash Redis через REST — БЕЗ npm-залежності, чистий fetch:
- env: `KV_REST_API_URL`, `KV_REST_API_TOKEN` (стандартні імена Vercel KV інтеграції).
- `export const kvEnabled = () => boolean` (обидві env задані).
- `kvCmd(cmd: (string|number)[]): Promise<unknown>` — `POST {KV_REST_API_URL}` з
  `Authorization: Bearer {token}`, body `JSON.stringify(cmd)`, відповідь `{result}`.
- Хелпери: `kvGetJSON<T>(key): Promise<T|null>` (GET + JSON.parse),
  `kvSetJSON(key, value, ttlSec?)` (SET [..., "EX", ttl]), `kvDel(key)`.
- Всі ключі з префіксом `jss:`.

## A2. Синхронізація стану — `POST/GET /api/state`

- Ключі KV: `jss:statuses` (StatusMap), `jss:seen` (string[]).
- `GET` → без KV: `{ enabled: false }`; з KV: `{ enabled: true, statuses, seen }`.
- `PUT` body `{ statuses: StatusMap, seen: string[] }` → merge із збереженим:
  statuses — по кожному url перемагає запис із більшим `ts`; seen — union, обрізати до
  останніх 30000. Зберегти, повернути `{ enabled: true, statuses, seen }` (змерджені).
- Без KV `PUT` → `{ enabled: false }` (200, не помилка).

## A3. Telegram: кнопки в кроні + вебхук `/api/telegram`

**Cron (зміни в `api/cron/route.ts`):**
- «Нові» з KV: ключ `jss:cron-seen` = string[] url. new = matched, яких немає в списку;
  після відправки додати всі url matched у список (кап 10000). Без KV — фолбек як зараз
  (published ≤ 2 дні = нове).
- Якщо KV є: замість одного великого повідомлення шлемо ОДНЕ повідомлення на вакансію
  (макс 15 за запуск, решта — підсумковим рядком) з inline-кнопками:
  `[[⭐ Цікаво, 🙈 Сховати, 📨 Відгукнувся]]`, callback_data `s:star:{h}` / `s:hidden:{h}` /
  `s:applied:{h}`, де `h = urlHash(url)` — стабільний hex-хеш (простий FNV-1a, 8 симв).
  Перед відправкою зберегти mapping `jss:cb:{h}` = url з TTL 30 днів.
- **Follow-up нагадування:** прочитати `jss:statuses`; для записів із
  `followupAt <= Date.now()` і статусом не `rejected`/`hidden` — надіслати в Telegram
  «⏰ Нагадування: {url}» (заголовок невідомий — просто url або збережений note),
  після відправки виставити `followupAt = null` і зберегти map.
- Без Telegram env — поведінка як зараз (повертає matched JSON).

**Вебхук `POST /api/telegram`:**
- Захист: env `TELEGRAM_WEBHOOK_SECRET`; перевіряти header
  `x-telegram-bot-api-secret-token`. Без env — роут повертає 404.
- Обробляти лише `callback_query` з data `s:{status}:{h}` (status ∈ star|hidden|applied).
  url = `jss:cb:{h}`; якщо нема — answerCallbackQuery("Застаріла кнопка").
  Оновити `jss:statuses`[url] = {status, ts: Date.now()}, зберегти.
  Відповісти `answerCallbackQuery` (text: "⭐ Збережено" тощо) через Bot API. Завжди 200.
- README: як зареєструвати вебхук (curl `setWebhook` з `secret_token`).

## A4. DOU-фетчер (`fetchers/dou.ts`, board "dou")

RSS `https://jobs.dou.ua/vacancies/feeds/?category=Front%20End` (server-side, headers UA).
Парсити XML регекспами (без залежностей): `<item>` → `<title>`, `<link>`, `<pubDate>`,
`<description>`. title формату "Посада в Company[, місто]" — company = сегмент після
останнього " в " (fallback "dou"). locations: сегмент після коми якщо є, інакше [].
remote = /remote|віддален/i.test(title+description). description — stripHtml + CDATA.
source: "dou". Додати в BOARDS registry.

## A5. Зарплати

- ashby: запит із `?includeCompensation=true`; `salary` =
  `j.compensation?.compensationTierSummary ?? null`.
- remotive: `salary` = `j.salary || null`.
- решта фетчерів: `salary: null` (поле опційне — можна просто не задавати).
- `filter.ts`: у `filterReason` нова гілка ПІСЛЯ «дата»: якщо `filters.withSalary` і
  `!job.salary` → причина `"зарплата"`. Тест додати.

## A6. Крос-джерельний дедуп (filter.ts)

Розширити `dedupeJobs`: другий прохід по результатам першого — ключ
`normCompany(company)+"|"+normTitle(title)`, де normCompany: lowercase, прибрати
`inc|llc|gmbh|ltd|labs?$`, пробіли/пунктуацію; normTitle: lowercase, прибрати пунктуацію
і зайві пробіли. При злитті перевага ATS-джерелу (не BoardSource) для url/source;
злиття локацій, найсвіжіша дата, сума dupCount, salary — перший не-null. Тести: та сама
вакансія з ashby і remotive з трохи різним написанням компанії зливається.

## A7. AI-скоринг — `POST /api/ai-score`

- Залежність: `@anthropic-ai/sdk` (єдина нова). env `ANTHROPIC_API_KEY`; без нього → 503
  `{ error: "ANTHROPIC_API_KEY не задано" }`.
- `src/config/profile.ts`: `export const PROFILE = "..."` — профіль кандидата українською
  або англійською: Senior Frontend Engineer, 7+ років, React / TypeScript / Next.js /
  Node.js, remote-only з України (Ukraine/Poland/Europe/EMEA), рівень senior;
  не цікавить: інтернатури, on-site поза Україною, чистий бекенд, QA, менеджмент.
  Коментар: «відредагуй під себе».
- Body: `{ jobs: { url, title, company, locations, description }[] }` — макс 25, description
  обрізати до 1200 симв. Модель: `process.env.AI_SCORE_MODEL || "claude-opus-4-8"`.
- Виклик: `client.messages.create` з `max_tokens: 4000` і структурованим виходом:
  `output_config: { format: { type: "json_schema", schema: {...} } }` — schema:
  `{ type:"object", properties:{ scores:{ type:"array", items:{ type:"object",
  properties:{ url:{type:"string"}, score:{type:"integer"}, verdict:{type:"string"} },
  required:["url","score","verdict"], additionalProperties:false } } },
  required:["scores"], additionalProperties:false }`.
  Промпт: system = «Ти оцінюєш відповідність вакансій профілю кандидата. score 0–10,
  verdict — 1 коротке речення українською (чому так/red flags). Профіль: {PROFILE}»,
  user = JSON вакансій. Парсити перший text-блок через JSON.parse.
- Відповідь: `{ scores: AiScore[] }`. `export const maxDuration = 60`.

## A8. Middleware basic auth (`src/middleware.ts`)

- env `BASIC_AUTH` формату `user:pass`. Якщо не задано — middleware пропускає все.
- Виключення (пропускати завжди): `/api/cron`, `/api/telegram` (мають власні секрети).
- Інакше перевіряти `Authorization: Basic ...` (atob), при невдачі 401 з
  `WWW-Authenticate: Basic realm="jobsearch"`.
- config.matcher: все крім `_next/static`, `_next/image`, `favicon.ico`.

## A9. .env.example / README

Додати: `KV_REST_API_URL`, `KV_REST_API_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`,
`ANTHROPIC_API_KEY`, `AI_SCORE_MODEL`, `BASIC_AUTH`. README: розділи про синхронізацію
(Vercel KV/Upstash marketplace), реєстрацію Telegram-вебхука, AI-скоринг (ціна залежить
від моделі; AI_SCORE_MODEL можна поставити claude-haiku-4-5 для економії), basic auth
і Vercel Deployment Protection як альтернатива.

---

## B1. Синхронізація стану в UI

`src/hooks/useSyncedStatuses.ts` (або інтеграція в JobsTab): на маунті `GET /api/state`;
якщо `enabled` — merge у локальні statuses (по ts) і seen (union), зберегти локально,
потім `PUT` змердженого назад. Після кожної зміни статусу — debounce 2с → `PUT`
{statuses, seen}. Індикатор у статус-рядку: «☁️ синхронізовано» / «локально (без KV)».
localStorage лишається основним джерелом при відсутності KV. Формат statuses в
localStorage МІГРУВАТИ: старі записи `{status, ts}` сумісні з JobStatusEntry — ок.

## B2. Нотатки + follow-up

У таблиці біля селекта статусу кнопка «✎». Клік розгортає під рядком (colspan) панель:
textarea нотатки + `<input type="date">` «нагадати» + кнопка зберегти. Пише в
JobStatusEntry (note, followupAt = date.getTime(); якщо статусу не було — статус
лишається порожнім? НІ: якщо запису нема, створити зі status: "star"). Бейдж 📝 біля
назви якщо є note (note в title). Якщо followupAt в минулому — бейдж ⏰.

## B3. Зарплата в UI

- Колонка «$» між Локації і Статус: `job.salary ?? "—"`, title = повний текст.
- У Filters: чекбокс «Лише з зарплатою» → `filters.withSalary`.

## B4. AI-оцінка в UI

- Кнопка «🤖 AI-оцінка» поруч із «⚡ Завантажити»: бере перші 20 відфільтрованих
  вакансій (за поточним сортуванням), POST `/api/ai-score` (з description з апі-відповіді;
  для кешованих без description — слати без нього). Відповідь зберігати в
  localStorage `jobSearchBuilder.ai.v1` = Record<url, AiScore>.
- Відображення: бейдж «{score}/10» біля назви (title = verdict), кольори:
  ≥7 зелений, 4–6 сірий, <4 червоний. Сортування «за релевантністю» враховує:
  якщо є aiScore — сортувати за ним, fallback scoreJob.
- 503 від роуту → показати message у статус-рядку.

## B5. Вкладка «📊 Статистика»

Третя вкладка. Дані: statusMap (+ кеш вакансій для назв). Показати:
- Лічильники по статусах (⭐ / 📨 / 📞 / 🎤 / 🏆 / ❌) — картки-плитки.
- «Відгуки за тижнями»: групувати applied/screening/... по ISO-тижню ts, простий
  bar-chart дівами (висота пропорційна, max 8 тижнів).
- Конверсія: applied → screening → interview → offer (число і %, від попереднього кроку).
- Список активної воронки: вакансії зі статусами applied/screening/interview
  (назва-лінк якщо є в кеші, інакше url; дата статусу; note якщо є).

## B6. Дрібне

- Чекбокс борда «DOU» у списку бордів (id "dou").
- Верифікація B: `npx tsc --noEmit` чисто, `npm run build` проходить. Дев-сервер не чіпати.
- Верифікація A: tsc/build/тести + живий прогін: dev-сервер на порту 3300, curl
  /api/state (без KV → enabled:false), /api/jobs з boards:["dou"] (реальні вакансії),
  /api/telegram без секрета → 404, /api/ai-score без ключа → 503. Убити сервер.
