# Job Search Next

Next.js-версія `job-search-tool.html` — інструмент для пошуку роботи: конструктор
Google-запитів по ATS-платформах + прямий фетч вакансій з Ashby/Lever/Greenhouse/
Workable/SmartRecruiters/BambooHR/Workday та джоб-бордів (Remotive/RemoteOK/
Arbeitnow/Jobicy/HN "Who is hiring"), з фільтрами, дедуплікацією, статусами
(міні-CRM) і щоденним звітом у Telegram через Vercel Cron.

## Стек

Next.js (App Router, `src/`), TypeScript strict, Tailwind CSS, vitest. Без
зайвих залежностей — тільки нативний `fetch`.

## Локальний запуск

```bash
npm install
npm run dev
```

Відкрий http://localhost:3000. UI — вкладка «🔎 Google-пошук» (як у референсі)
та вкладка «⚡ Вакансії» (фетч через API-роути нижче).

Тести чистої логіки (`src/lib`):

```bash
npm test
```

Перевірка типів і білд:

```bash
npx tsc --noEmit
npm run build
```

## API-роути (server-side, без CORS-проксі)

- `POST /api/jobs` — body `{ companies: string[], boards: string[] }`, де
  `companies` — рядки `platform:slug` (напр. `"ashby:clickup"`,
  `"workday:tenant.wd5/SiteName"`), `boards` — назви джоб-бордів
  (`remotive`, `remoteok`, `arbeitnow`, `jobicy`, `hnhiring`). Тягне все
  паралельно (`Promise.allSettled`), дедуплікує, помилка одного джерела не
  валить решту (потрапляє в `errors`). Максимальна тривалість — 60с.
- `GET /api/probe?name=<company>` — пробує назву компанії на
  ashby/lever/greenhouse/workable/smartrecruiters, повертає, де знайдено і
  скільки вакансій.
- `GET /api/cron` — щоденний збір (Vercel Cron, `vercel.json`): тягне
  дефолтний/налаштований список компаній+бордів (+ `dou`), фільтрує
  (remote-only, регіони Ukraine/Poland/Europe/EMEA/Remote, свіжість ≤2 дні,
  ключові слова), і якщо задані Telegram-креденшели — шле повідомлення. Без
  KV — одне зведене повідомлення (як у фазі 1); з KV — окреме повідомлення
  на кожну нову вакансію з кнопками статусів + follow-up-нагадування. Завжди
  повертає `{ matched: Job[] }`.
- `GET/PUT /api/state` — синхронізація статусів/seen через KV (розділ нижче).
  Без KV: `{ enabled: false }`.
- `POST /api/telegram` — вебхук Telegram для кнопок статусів (розділ нижче).
  Без `TELEGRAM_WEBHOOK_SECRET`: 404.
- `POST /api/ai-score` — AI-скоринг вакансій через Claude (розділ нижче). Без
  `ANTHROPIC_API_KEY`: 503.
- `GET/POST /api/settings` — статус налаштувань і конфіг Telegram-бота через
  UI (розділ нижче).

BambooHR і Workday на сервері тягнуться напряму (без `proxy.js` — CORS не
проблема для server-side fetch).

## Деплой на Vercel

Варіант 1 — CLI:

```bash
npm i -g vercel
vercel
vercel --prod
```

Варіант 2 — імпорт git-репозиторію на https://vercel.com/new (framework
`Next.js` визначається автоматично).

Після деплою додай env-змінні (Project Settings → Environment Variables) —
див. таблицю нижче. `vercel.json` вже містить cron-задачу
(`0 7 * * *` — щодня о 07:00 UTC → `/api/cron`); Vercel Cron доступний на
платних планах, а на Hobby виконується не частіше раз на день.

### Змінні середовища

| Змінна               | Обов'язкова | Опис |
|----------------------|-------------|------|
| `TELEGRAM_BOT_TOKEN`  | ні | Токен бота (@BotFather). Без нього `/api/cron` просто повертає JSON без відправки. Альтернатива — налаштувати через UI (⚙️); збережене в UI має пріоритет над env. |
| `TELEGRAM_CHAT_ID`    | ні | ID чату/каналу, куди слати звіт. Альтернатива — налаштувати через UI (⚙️); збережене в UI має пріоритет над env. |
| `CRON_SECRET`         | ні (рекомендовано на проді) | Якщо задано — `/api/cron` вимагає `Authorization: Bearer <CRON_SECRET>`. Vercel Cron шле цей header автоматично. |
| `CRON_COMPANIES`      | ні | Кома-розділений список `platform:slug` для крону. Дефолт — той самий набір, що `DEFAULT_COMPANIES` у референс-HTML (ashby: clickup/linear/openai/supabase/elevenlabs, lever: spotify/palantir/binance, greenhouse: gitlab/duolingo, workable: netguru). |
| `CRON_BOARDS`         | ні | Кома-розділений список бордів для крону. Дефолт: `remotive, arbeitnow`. |
| `CRON_KEYWORDS`       | ні | Кома-розділені ключові слова фільтра крону. Дефолт: `frontend, front-end, react, typescript, fullstack, full stack`. |
| `KV_REST_API_URL`     | ні | REST URL Vercel KV / Upstash Redis. Вмикає синхронізацію (`/api/state`), нові-детекцію крону і кнопки в Telegram. |
| `KV_REST_API_TOKEN`   | ні | Токен до KV REST API. |
| `TELEGRAM_WEBHOOK_SECRET` | ні | Секрет вебхука `/api/telegram` (`x-telegram-bot-api-secret-token`). Без нього роут відповідає 404. |
| `ANTHROPIC_API_KEY`   | ні | Ключ Anthropic для `/api/ai-score`. Без нього роут відповідає 503. |
| `AI_SCORE_MODEL`      | ні | Модель для AI-скорингу. Дефолт `claude-opus-4-8`. |
| `BASIC_AUTH`          | ні | `user:pass` — basic auth на весь застосунок, крім `/api/cron` і `/api/telegram`. |

Скопіюй `.env.example` у `.env.local` для локальної розробки.

## Синхронізація стану (Vercel KV / Upstash Redis)

`/api/state` (`GET`/`PUT`) синхронізує статуси вакансій (міні-CRM) і список
"вже бачених" між пристроями/браузерами через KV. Підключення:

1. У Vercel Dashboard → проєкт → Storage → додай **Vercel KV** (або через
   маркетплейс — **Upstash for Redis**, теж REST-сумісний).
2. Інтеграція сама проставить env-змінні `KV_REST_API_URL` і
   `KV_REST_API_TOKEN` (Project Settings → Environment Variables).
3. Без KV `/api/state` повертає `{ enabled: false }`, і клієнт лишається на
   локальному `localStorage` — нічого не ламається.

Той самий KV вмикає в `/api/cron`: детекцію "нових" вакансій між запусками
(замість наближеного "published ≤ 2 дні"), окремі повідомлення на вакансію
з inline-кнопками статусів (⭐/🙈/📨) та follow-up-нагадування за
`followupAt` зі статусів.

## Мультикористувацький режим (для тестерів)

Одну задеплоєну апку можна роздати кільком тестерам — кожен у своєму
браузері отримує власний простір: свої статуси/seen вакансій, свій
Telegram-бот (налаштований через ⚙️) і свій дайджест від крону. Без
логіну/паролів — ідентифікація через анонімний `uid`:

- При першому відкритті клієнт генерує `crypto.randomUUID()` і зберігає
  його в `localStorage` (`jobSearchBuilder.uid`). Усі запити до
  `/api/state` і `/api/settings` шлють цей uid у заголовку `x-user-id`.
- Сервер валідує заголовок (`/^[a-zA-Z0-9-]{8,64}$/`) і, якщо він валідний,
  читає/пише KV-ключі під префіксом `jss:u:{uid}:...` — окремо статуси,
  seen, конфіг Telegram і crone-seen для цього користувача.
- **Очистив `localStorage` браузера — отримав новий простір** (старі дані
  залишаються в KV під старим uid, але доступу до них більше нема).
- Реєстр відомих uid (`jss:users`) обмежений 200 записами — це простий
  захист від необмеженого росту KV. Понад капом новий uid все одно працює
  (свій стан зберігає нормально), просто крон його не побачить (не пришле
  дайджест) і в реєстрі він не з'явиться.
- Запит **без** заголовка `x-user-id` (або з невалідним значенням) працює
  зі старими "власними" (owner) ключами `jss:statuses`, `jss:seen`,
  `jss:config` тощо — це зворотна сумісність із попередніми фазами.
  **Env-змінні `TELEGRAM_BOT_TOKEN`/`TELEGRAM_CHAT_ID` стосуються лише
  owner-простору** — інші користувачі повинні налаштувати свого бота через
  ⚙️ (потрібен KV).
- `/api/jobs`, `/api/ai-score`, `/api/probe` лишаються стейтлес і не
  персоналізуються.

## Telegram-бот через UI (без env)

Замість `TELEGRAM_BOT_TOKEN`/`TELEGRAM_CHAT_ID` в env, бота можна налаштувати
у самому застосунку: кнопка ⚙️ → секція «Telegram-бот» → вставити токен і
chat_id → «Зберегти». Вимагає підключеного KV (значення зберігаються в
`jss:config`, ключі `telegramToken`/`telegramChatId`). Токен перевіряється
запитом `getMe` до Bot API перед збереженням і ніколи не повертається назад
у відповідях API (write-only). Порожнє значення поля видаляє його з
конфігу. Збережене через UI (KV) має пріоритет; env-змінні працюють як дефолт — `GET /api/settings` показує обидва прапорці (`telegram.env`,
`telegram.kvConfig`) і замаскований `chatIdMasked` активного chat_id.

## Telegram-вебхук (кнопки статусів)

Щоб кнопки під повідомленнями крону (`⭐ Цікаво` / `🙈 Сховати` /
`📨 Відгукнувся`) реально оновлювали статус вакансії, потрібен зареєстрований
вебхук на `/api/telegram`:

```bash
curl -X POST "https://api.telegram.org/bot<TOKEN>/setWebhook" \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://<your-deployment>.vercel.app/api/telegram",
    "secret_token": "<той самий TELEGRAM_WEBHOOK_SECRET>"
  }'
```

Перевірити поточний вебхук: `GET https://api.telegram.org/bot<TOKEN>/getWebhookInfo`.
Без `TELEGRAM_WEBHOOK_SECRET` роут `/api/telegram` відповідає 404 (вебхук
вважається вимкненим).

## AI-скоринг вакансій

`POST /api/ai-score` (body `{ jobs: [...] }`, макс 25, description обрізається
до 1200 симв.) шле вакансії в Claude (`@anthropic-ai/sdk`, `ANTHROPIC_API_KEY`)
зі структурованим виходом (`json_schema`) і повертає `{ scores: { url, score,
verdict }[] }`. Профіль кандидата задається в UI — ⚙️ Налаштування → «Профіль
кандидата» (не в коді): зберігається в `localStorage`
(`jobSearchBuilder.profile`) і, якщо підключено KV, додатково через
`POST /api/settings { profile }`. Без профілю (ні в localStorage, ні в KV)
роут повертає 400. Ціна залежить від моделі (`AI_SCORE_MODEL`); дефолт
`claude-opus-4-8` — якісніше й дорожче, для економії постав
`claude-haiku-4-5`. Без `ANTHROPIC_API_KEY` роут повертає 503.

## Basic auth / захист деплою

`src/middleware.ts` перевіряє `Authorization: Basic ...` проти env `BASIC_AUTH`
(`user:pass`) для всього застосунку, крім `/api/cron` і `/api/telegram` (у них
власні секрети). Без `BASIC_AUTH` middleware нічого не перевіряє. Альтернатива
на Vercel — **Deployment Protection** (Project Settings → Deployment
Protection, Vercel Authentication/Password Protection) замість або на додачу
до basic auth.

## Як додати компанію/платформу

- Компанія на вже підтримуваній ATS: просто додай рядок `platform:slug` у
  textarea компаній на вкладці «⚡ Вакансії» (напр. `ashby:notion`). Slug —
  зазвичай частина URL кар'єрної сторінки компанії. Використай CompanyProbe
  («🔍 Знайти ATS») щоб визначити платформу за назвою компанії.
- Нова ATS-платформа: додай файл у `src/lib/fetchers/<platform>.ts` з
  функцією `async (slug: string) => Job[]`, зареєструй у `ATS` в
  `src/lib/fetchers/index.ts`, додай назву в тип `AtsSource`
  (`src/lib/types.ts`).
- Новий джоб-борд: аналогічно, файл `src/lib/fetchers/<board>.ts` з функцією
  `async () => Job[]`, реєстрація у `BOARDS`, тип `BoardSource`.

Усі фетчери: User-Agent `Mozilla/5.0 (job-search-next)`, таймаут 15с
(`AbortSignal.timeout(15000)`), `description` — plain text (HTML знято без
DOM, регексом) обрізаний до 5000 символів, `id = "${source}:${url}"`.
