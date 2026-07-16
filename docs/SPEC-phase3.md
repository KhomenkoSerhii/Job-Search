# Job Search Next — фаза 3: налаштування, i18n, тема

Розширення `/Users/serhiikh/Desktop/JobSearch/job-search-next`. Базові спеки: SPEC.md, SPEC2.md.
`src/lib/types.ts` УЖЕ оновлено (AppSettings, SettingsStatus) — не редагувати.

## Оновлені типи (готово, контракт)

```ts
export interface AppSettings {            // зберігається в KV: jss:config
  telegramToken?: string;
  telegramChatId?: string;
}
export interface SettingsStatus {         // відповідь GET /api/settings
  kv: boolean;                            // KV налаштований
  ai: boolean;                            // ANTHROPIC_API_KEY є
  telegram: {
    env: boolean;                         // токен+чат задані через env
    kvConfig: boolean;                    // токен+чат збережені в KV
    chatIdMasked: string | null;          // напр. "5763…54" або null
  };
}
```

## Зони

- **Агент A (сервер):** `src/lib/config.ts`, `src/app/api/settings/route.ts`,
  зміни `src/app/api/cron/route.ts` і `src/app/api/telegram/route.ts` (читання конфігу),
  README/.env.example нотатки.
- **Агент B (клієнт):** `src/lib/i18n/` (НОВА тека — виняток: B може створити її в lib,
  A її не чіпає), `src/hooks/useTheme.ts`, `src/hooks/useI18n.tsx`, `src/components/*`,
  `src/app/page.tsx`, `src/app/globals.css`, `src/app/layout.tsx`.

---

## A1. Конфіг бота через KV (`src/lib/config.ts`)

- KV-ключ `jss:config` = AppSettings.
- `getTelegramConfig(): Promise<{token: string, chatId: string} | null>` —
  пріоритет: env (`TELEGRAM_BOT_TOKEN`+`TELEGRAM_CHAT_ID`) → KV `jss:config` → null.
  Без KV і без env → null. Помилка KV → лише env.

## A2. `GET/POST /api/settings`

- `GET` → SettingsStatus (див. типи). chatIdMasked: перші 4 + "…" + останні 2 символи
  фактично активного chat_id (env або KV), або null.
- `POST` body `{ telegramToken?: string, telegramChatId?: string }`:
  - без KV → 400 `{ error: "Спершу підключи KV (Vercel Storage)" }`;
  - зберегти в `jss:config` (merge з наявним; порожній рядок = видалити поле);
  - перед збереженням валідувати токен запитом `getMe` до Bot API → якщо `ok:false`,
    400 `{ error: "Невалідний токен" }`; якщо токен не передано (лише chatId) — без перевірки;
  - відповідь: оновлений SettingsStatus.
- НІКОЛИ не повертати токен назад (write-only).

## A3. Використання конфігу

- `api/cron/route.ts`: замість прямого читання env — `const tg = await getTelegramConfig()`.
- `api/telegram/route.ts`: `answerCallbackQuery` бере токен так само через getTelegramConfig.
  (`TELEGRAM_WEBHOOK_SECRET` лишається тільки env — це секрет інфраструктури.)
- Поведінка без жодного конфігу не змінюється (тихо скіпає Telegram).

Верифікація A: tsc/build/тести; dev на 3300: GET /api/settings → все false локально;
POST /api/settings з токеном → 400 без KV. Убити сервер.

---

## B1. i18n (без бібліотек)

- `src/lib/i18n/uk.ts`, `src/lib/i18n/en.ts` — плоскі словники `Record<string, string>`
  з крапковими ключами (`"tabs.google"`, `"filters.presets"`, ...). en — повний переклад.
  Підтримка підстановок `{n}` → `t("jobs.shown", {n: 5})`.
- `src/hooks/useI18n.tsx`: React-контекст `I18nProvider` + хук `useI18n()` →
  `{ t, lang, setLang }`. lang: 'uk' | 'en'; збереження в localStorage
  `jobSearchBuilder.lang`; дефолт: `navigator.language.startsWith("uk"||"ru") ? "uk" : "en"`
  (SSR-safe: initial "uk", у effect визначити). `t(key)` — fallback на uk, потім на сам key.
- Перекласти ВСІ user-facing рядки в: page.tsx, Tabs (лейбли передаються з page),
  GoogleTab, JobsTab, JobsTable, Filters, CompanyProbe, StatsTab, SettingsModal.
  技术ічні значення (назви платформ, site:домени, формати slug) не перекладаються.
  Дефолтні keywords/локації у фільтрах — НЕ перекладати (це дані, не UI).

## B2. Перемикач мов у навбарі

Верхній рядок сторінки: справа від заголовка — компактний перемикач `UA | EN`
(кнопки-пігулки, активна підсвічена) + кнопка «⚙️» (відкриває налаштування).
На вузьких екранах не ламати верстку (flex-wrap).

## B3. Тема (`src/hooks/useTheme.ts`)

- Налаштування `{ mode: "auto" | "light" | "dark", accent: string }` в localStorage
  `jobSearchBuilder.theme`.
- Застосування: `document.documentElement.dataset.theme = resolvedMode` і
  `style.setProperty("--accent", accent)` (+ `--accent-fg` контрастний: для світлих
  акцентів темний текст — простий luminance-чек).
- `globals.css`: перевести палітру так, щоб `[data-theme="dark"]` /
  `[data-theme="light"]` перекривали prefers-color-scheme (auto = без data-theme,
  media query як зараз).
- Пресети акцентів у налаштуваннях: 6 кольорів (індиго-дефолт, синій, зелений,
  помаранчевий, рожевий, червоний) + `<input type="color">` для довільного.

## B4. Вікно налаштувань (`src/components/SettingsModal.tsx`)

Модалка (overlay + картка, Esc/клік-поза закриває). Секції:

1. **Мова** — той самий перемикач UA/EN.
2. **Тема** — режим (Авто/Світла/Темна — сегмент-контрол) + акцентні кольори (B3).
3. **Telegram-бот**:
   - Статус із GET /api/settings: рядки «Через env ✅/—», «Через налаштування ✅/—»,
     «KV: ✅/—», «AI: ✅/—», chatIdMasked якщо є.
   - Форма: input токен (type password) + input chat_id + кнопка «Зберегти» →
     POST /api/settings; показ помилки/успіху. Дисейбл форми якщо kv=false, з
     підказкою «Потрібен KV (Vercel → Storage → Upstash Redis)».
   - **Акордеон «Як створити бота» (інструкція)**: кроки — @BotFather → /newbot →
     токен сюди; дізнатись chat_id через @userinfobot; для кнопок — зареєструвати
     вебхук (показати готову curl-команду БЕЗ токена: з плейсхолдером `<TOKEN>` і
     доменом `window.location.origin`, секрет — плейсхолдер `<TELEGRAM_WEBHOOK_SECRET>`);
     нотатка що дайджест ходить 3р/день і шле тільки нове. Двомовно через i18n.
4. **Довідка** — маленький блок: версія (текст "v2"), лінк на GitHub-репо (плейсхолдер #).

Стан модалки — useState у page.tsx; ⚙️ у навбарі відкриває.

Верифікація B: tsc + build чисті; dev-сервер не запускати.
