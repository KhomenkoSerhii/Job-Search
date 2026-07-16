# Job Search Next — специфікація міграції та нових фіч

Мета: переписати `job-search-tool.html` (та `proxy.js`) на Next.js із деплоєм на Vercel,
додавши нові фічі. Референс-імплементація — `/Users/serhiikh/Desktop/JobSearch/job-search-tool.html`:
**читай її** — вся логіка фільтрів, фетчерів, синонімів локацій і query-білдера вже написана й
перевірена, її треба портувати 1:1 (плюс зміни, описані нижче), а не вигадувати заново.

## Стек і структура

- Next.js 15, App Router, `src/` dir, TypeScript **strict**, Tailwind CSS, ESLint.
- Юніт-тести: vitest (`npm test`). Тестуємо чисту логіку (`src/lib`), не UI.
- Мова UI: українська (копіюй тексти з HTML-референсу).
- Темна/світла тема через `prefers-color-scheme` (Tailwind `dark:`), палітра як у референсі
  (accent `#4338ca` / dark `#7c83ff`, фони `#f6f7fb`/`#0f1117`, картки `#fff`/`#171a23`).
- Директорія проєкту: `/Users/serhiikh/Desktop/JobSearch/job-search-next`
- Жодних додаткових npm-залежностей, крім: next, react, tailwind, typescript, vitest,
  @types/*. Ніяких axios/zod/lodash — тільки нативний fetch і власний код.

```
src/
  lib/
    types.ts          // спільні типи
    regions.ts        // REGION_SYNONYMS + expandRegionTerm (порт з HTML)
    filter.ts         // filterReason, jobMatches, scoreJob, dedupeJobs
    google-query.ts   // побудова Google/Bing/DDG запитів (порт Google-вкладки)
    fetchers/
      index.ts        // реєстр: усі фетчери за назвою джерела
      ashby.ts  lever.ts  greenhouse.ts  smartrecruiters.ts  workable.ts
      bamboohr.ts  workday.ts          // server-side, CORS не проблема
      remotive.ts  remoteok.ts  arbeitnow.ts  jobicy.ts  hnhiring.ts
  app/
    api/jobs/route.ts     // POST: тягне вакансії з усіх джерел
    api/probe/route.ts    // GET: пошук компанії на всіх ATS
    api/cron/route.ts     // GET: щоденний збір + Telegram-звіт
    layout.tsx  page.tsx  globals.css
  components/
    Tabs.tsx  GoogleTab.tsx  JobsTab.tsx
    Filters.tsx  JobsTable.tsx  CompanyProbe.tsx
  hooks/
    useLocalStorage.ts   // typed hook з JSON-серіалізацією
vercel.json              // cron: щодня 07:00 UTC → /api/cron
.env.example             // TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID, CRON_SECRET
README.md                // запуск, деплой на Vercel, налаштування cron/Telegram
```

## Типи (`src/lib/types.ts`) — КОНТРАКТ, не змінювати

```ts
export type AtsSource =
  | "ashby" | "lever" | "greenhouse" | "smartrecruiters" | "workable"
  | "bamboohr" | "workday";
export type BoardSource =
  | "remotive" | "remoteok" | "arbeitnow" | "jobicy" | "hnhiring";
export type Source = AtsSource | BoardSource;

export interface Job {
  id: string;            // стабільний: `${source}:${url}`
  source: Source;
  company: string;
  title: string;
  url: string;
  locations: string[];
  remote: boolean;
  published: string | null;  // ISO 8601
  description: string;       // plain text, обрізаний до 5000 симв.
  dupCount?: number;          // після dedupeJobs
}

export interface FetchError { source: string; message: string }

export interface JobsResponse { jobs: Job[]; errors: FetchError[] }

export type JobStatus =
  | "star" | "hidden" | "applied" | "screening" | "interview" | "offer" | "rejected";

export interface FilterState {
  keywords: string;      // кома-розділені
  regions: string;       // кома-розділені
  days: string;          // "" | "1" | "3" | "7" | "14" | "30" | "90"
  remoteOnly: boolean;
  searchDesc: boolean;
}
```

## API-контракти

### POST `/api/jobs`
Body: `{ companies: string[], boards: string[] }`
- `companies` — рядки формату `platform:slug`, напр. `"ashby:clickup"`,
  `"workday:nvidia.wd5/NVIDIAExternalCareerSite"`. Невалідні рядки ігноруються.
- `boards` — назви BoardSource.
- Сервер тягне все паралельно (`Promise.allSettled`), нормалізує в `Job`,
  **дедуплікує** (`dedupeJobs`), обрізає description до 5000 симв.
- Відповідь: `JobsResponse`. Помилка одного джерела НЕ валить решту — йде в `errors`.
- `export const maxDuration = 60`.

### GET `/api/probe?name=<name>`
- Нормалізує name → slug (lowercase, прибрати все крім `[a-z0-9-]`).
- Паралельно пробує ashby/lever/greenhouse/workable/smartrecruiters.
- Відповідь: `{ found: { platform: string; slug: string; count: number }[] }`.

### GET `/api/cron`
- Захист: якщо є env `CRON_SECRET`, вимагати header `Authorization: Bearer <CRON_SECRET>`
  (Vercel Cron шле його автоматично), інакше 401.
- Список компаній/бордів для крону: env `CRON_COMPANIES` (кома-розділений список
  `platform:slug`) та `CRON_BOARDS` (кома-розділений список бордів); дефолти — ті самі,
  що DEFAULT_COMPANIES у референсі + boards: remotive, arbeitnow.
- Тягне вакансії, фільтрує дефолтним фільтром (keywords з env `CRON_KEYWORDS`,
  дефолт "frontend, front-end, react, typescript, fullstack, full stack"; remote-only;
  регіони "Ukraine, Poland, Europe, EMEA, Remote"; свіжість ≤ 2 дні).
- Якщо задані `TELEGRAM_BOT_TOKEN` і `TELEGRAM_CHAT_ID` — шле повідомлення
  через `https://api.telegram.org/bot<token>/sendMessage` (HTML parse_mode):
  список нових вакансій (назва — лінк, компанія, локації). Без токена — просто
  повертає JSON `{ matched: Job[] }` (це і є відповідь роуту в обох випадках).
- Стан «що вже бачили» між запусками: без БД. Дефінюємо «нове» = published за
  останні 2 дні. (Свідоме спрощення; БД не додаємо.)

`vercel.json`: `{ "crons": [{ "path": "/api/cron", "schedule": "0 7 * * *" }] }`

## Фетчери (порт з HTML + proxy.js, server-side)

Кожен: `async (slug: string) => Job[]` (борди: `async () => Job[]`), User-Agent
`"Mozilla/5.0 (job-search-next)"`, таймаут 15 с через `AbortSignal.timeout(15000)`.
ATS-фетчери (ashby, lever, greenhouse, smartrecruiters, workable) — ендпоінти і мапінг
полів точно як у референс-HTML (функції `FETCHERS.*`). bamboohr і workday — як у
референсі, але БЕЗ проксі (прямий fetch, ми на сервері). Workday: пагінація по 20,
максимум 100; `postedOn` («Posted 3 Days Ago») → приблизна дата, як у референсі.

Нові борд-фетчери (усі GET, без ключів):
- **remotive**: `https://remotive.com/api/remote-jobs?category=software-dev&limit=200`
  → `jobs[]`: title, company_name, url, candidate_required_location (→ locations,
  спліт по комі), publication_date, description (HTML → strip). remote: true завжди.
- **remoteok**: `https://remoteok.com/api` → масив, перший елемент — legal-заглушка,
  пропустити. Поля: position→title, company, url, location (→ locations), date→published,
  description. remote: true. Фільтрувати елементи без position.
- **arbeitnow**: `https://www.arbeitnow.com/api/job-board-api` → `data[]`: title,
  company_name, url, location, remote (boolean), created_at (unix seconds!),
  description, tags. locations: [location].
- **jobicy**: `https://jobicy.com/api/v2/remote-jobs?count=100` → `jobs[]`: jobTitle,
  companyName, url, jobGeo (→ locations), pubDate, jobExcerpt+jobDescription.
  remote: true.
- **hnhiring**: Algolia: знайти останній тред
  `https://hn.algolia.com/api/v1/search_by_date?query="who is hiring"&tags=story,author_whoishiring&hitsPerPage=1`
  → взяти objectID → `https://hn.algolia.com/api/v1/items/{id}` → children[] (топ-рівень) —
  кожен коментар = вакансія: title = перший рядок тексту (до `<p>`, strip HTML, обрізати
  до 120 симв), company = перший сегмент до `|` якщо є, url = `https://news.ycombinator.com/item?id={child.id}`,
  locations: шукати в тексті слова remote/onsite + локації не парсимо глибоко — locations=[],
  remote = /remote/i.test(text), published = created_at, description = strip HTML тексту.
  Обрізати до перших 200 коментарів.

`fetchers/index.ts`: `export const ATS: Record<AtsSource, (slug: string) => Promise<Job[]>>`
та `export const BOARDS: Record<BoardSource, () => Promise<Job[]>>`.

## Логіка (`src/lib/filter.ts`, `regions.ts`, `google-query.ts`)

Порт із референсу **без зміни поведінки**, з двома доповненнями:

1. `scoreJob(job, filters): number` — новий скоринг для сортування «за релевантністю»:
   +3 keyword у назві; +1 keyword в описі; +2 якщо локації містять Ukraine/Poland
   (через expandRegionTerm); +1 якщо Europe/EMEA; +1 remote; +2 якщо published ≤ 3 днів,
   +1 якщо ≤ 14 днів; −2 якщо title матчить /(intern|internship|director|vp |head of)/i.
2. `filterReason(job, filters): string | null` — як у референсі (порядок: ключові слова →
   лише remote → локації → дата), але filters передаються параметром (чиста функція).
3. `dedupeJobs(jobs: Job[]): Job[]` — як у референсі (ключ company+title lowercase,
   злиття локацій, найсвіжіша дата, dupCount).
4. `regions.ts` — REGION_SYNONYMS та expandRegionTerm скопіювати з референсу.
5. `google-query.ts` — порт функцій kwGroup/locPart/afterPart/buildQuery/buildDiagnosticQuery/
   ENGINES/countWords + EU_GROUP + QDR_DAYS + DATE_RANK/DATE_LABEL/MAX_DATE_BY_IDX +
   список PLATFORMS (з site/note/idx). Все як чисті функції: параметри замість document.*.

Тести (vitest, `src/lib/__tests__/`): dedupeJobs (злиття, dupCount, найсвіжіша дата),
filterReason (кожна гілка), scoreJob (монотонність: більше збігів → вищий бал),
expandRegionTerm (europe → kyiv через вкладеність), buildQuery (site-група, intitle,
after:, мінус-слова, countWords).

## UI

Одна сторінка, дві вкладки (клієнтські компоненти, стан у localStorage через
`useLocalStorage`; ключі localStorage ті самі, що в референсі — щоб описати міграцію
не треба, це нове origin).

### Вкладка «🔎 Google-пошук» — порт як є
Все з референсу: textarea ключових слів (OR-формат), мінус-слова, локація, дата-селект,
чекбокси intitle/expandLoc/combined, мультивибір платформ (грід карток), список лінків
(комбінований + по платформі + запасний при relax + діагностика), Bing/DDG-лінки,
копіювання, позначки «✓ відкривав», попередження про >32 слова, кнопка «відкрити все»,
кнопка «⇄ з фільтрів Jobs-вкладки».

### Вкладка «⚡ Вакансії» (колишній API-пошук)
- Textarea компаній (формат `platform:slug`, `#`-коментарі) + **нова секція «Джоб-борди»**:
  чекбокси remotive/remoteok/arbeitnow/jobicy/hnhiring (дефолт: remotive, arbeitnow on).
- CompanyProbe: інпут + кнопка «🔍 Знайти ATS» → GET /api/probe → результати з
  кнопками «➕ додати».
- Фільтри: пресети (строгий/широкий), keywords, regions, days, remoteOnly, searchDesc —
  як у референсі.
- Кнопка «⚡ Завантажити» → POST /api/jobs → таблиця. Кеш останньої відповіді в
  localStorage (без description!) + показ при завантаженні сторінки з позначкою давності.
- Розбивка «відсіяли — ключові слова: −N, …» як у референсі.
- Таблиця: колонки Дата / Компанія / Вакансія / Локації / Статус / Дії.
  Сортування кліком по заголовку (дата ↓ дефолт) + опція «за релевантністю» (scoreJob).
  Бейджі: new (не було в KEY_SEEN), remote, ×N дублів, source-бейдж для бордів.
  Локації: перші 5 + «+N» (повний список у title).
- **Статуси (міні-CRM)**: замість пари ⭐/🙈 — селект на рядку зі значеннями
  JobStatus (⭐ обране, 🙈 приховане, 📨 відгукнувся, 📞 скринінг, 🎤 інтерв'ю,
  🏆 офер, ❌ відмова) + «—» (без статусу). Зберігати `{url: {status, ts}}`.
  Режими перегляду: Всі (без прихованих) / 🆕 Нові / ⭐ Обрані / 📨 Відгуки
  (усі статуси applied..rejected, БЕЗ фільтрів дати-локацій) / 🙈 Приховані.
- Seen-трекінг: як у референсі (KEY_SEEN, позначати після фетчу, бейдж new,
  «Нових з минулого разу: N»).

## Перевірка (зробить окремий рев'ю-пас, але агенти мають самі прогнати)
- `npm run build` — без помилок; `npm test` — зелений; `npx tsc --noEmit` — чисто.
- `npm run dev` + `curl -X POST localhost:3000/api/jobs -d '{"companies":["ashby:linear"],"boards":["arbeitnow"]}' -H 'Content-Type: application/json'` — повертає jobs.
