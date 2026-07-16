# Job Search Next — фаза 4: мультикористувацький режим (для тестерів)

Мета: одну задеплоєну апку можна роздати кільком користувачам; кожен у своєму браузері
отримує власний простір: свої статуси/seen, свій Telegram-бот (налаштований через ⚙️),
свій дайджест від крону. Ідентифікація — анонімний uid у localStorage (без логіну).

Проєкт: /Users/serhiikh/Desktop/JobSearch/job-search-next. Попередні спеки: SPEC.md/2/3.

## Ідентифікація

- Клієнт: хук `src/hooks/useUserId.ts` — `getUserId(): string`: читає localStorage
  `jobSearchBuilder.uid`; якщо нема — генерує `crypto.randomUUID()` і зберігає.
  SSR-safe (тільки на клієнті; на сервері повертає "").
- Усі fetch-запити клієнта до `/api/state` і `/api/settings` шлють header
  `x-user-id: <uid>`.
- Сервер: `src/lib/user.ts` — `getUid(request): string | null`: header `x-user-id`,
  валідація `/^[a-zA-Z0-9-]{8,64}$/`, інакше null.

## KV-схема (нова)

- `jss:u:{uid}:statuses`, `jss:u:{uid}:seen`, `jss:u:{uid}:config`,
  `jss:u:{uid}:cron-seen` — усе як було, але на користувача.
- `jss:users` — JSON-масив відомих uid (реєструється при першому POST
  /api/settings або PUT /api/state; кап 200 uid, нові після капу не додаються
  в реєстр (їхній стан працює, але крон їх не бачить) — простий захист).
- **Зворотна сумісність:** запит БЕЗ валідного uid працює зі старими ключами
  (`jss:statuses` тощо) — це «власник» (owner). Env-конфіг Telegram належить owner.

## Зміни по файлах

**Сервер:**
1. `src/lib/user.ts` (новий) — getUid + `userKey(uid|null, suffix)`:
   `uid ? "jss:u:"+uid+":"+suffix : "jss:"+suffix`.
2. `src/app/api/state/route.ts` — ключі через userKey(getUid(request), ...).
   Реєстрація uid у `jss:users` при PUT (якщо ще нема, кап 200).
3. `src/app/api/settings/route.ts` + `src/lib/config.ts` —
   `getTelegramConfig(uid: string | null)`: KV `userKey(uid,"config")` → (лише для
   owner/null) env → null. `getSettingsStatus(uid)`: telegram.env показувати true
   лише для owner. POST зберігає у userKey(uid,"config") + реєструє uid.
4. `src/app/api/cron/route.ts` — головна зміна: вакансії фетчаться ОДИН раз, потім
   цикл по користувачах: owner (null) + усі uid з `jss:users`. Для кожного:
   `getTelegramConfig(uid)`; якщо нема — скіп. Персональний diff через
   `userKey(uid,"cron-seen")`, персональні follow-up із `userKey(uid,"statuses")`.
   callback-мапінг: `jss:cb:{h}` тепер зберігає JSON `{url, uid}` (uid може бути null).
   Ліміт: MAX_PER_JOB_MESSAGES=15 на користувача. Помилка одного користувача не
   валить решту.
5. `src/app/api/telegram/route.ts` — читає `{url, uid}` з `jss:cb:{h}` і пише статус
   у `userKey(uid,"statuses")`. Сумісність: якщо в KV лежить старий формат
   (просто рядок-url) — вважати uid=null.

**Клієнт:**
6. `src/hooks/useUserId.ts` (новий).
7. `src/components/JobsTab.tsx` — обидва fetch до /api/state з header x-user-id.
8. `src/components/SettingsModal.tsx` — fetch до /api/settings з header x-user-id.
   Хінт при kv:false доповнити: «на цьому деплої KV не підключений — налаштування
   бота недоступні» (i18n-ключі оновити в uk/en).

**Тести:** у `src/lib/__tests__/` додати тести userKey (owner/uid) і валідації getUid
(мок Request з headers).

**README:** розділ «Мультикористувацький режим»: як це працює, ліміт 200,
що uid анонімний і живе в localStorage браузера (очистив сторедж — новий простір),
env-переменні Telegram стосуються лише owner-простору.

## НЕ робити

- Жодної автентифікації/паролів — анонімний uid достатній для тестування.
- `/api/jobs`, `/api/ai-score`, `/api/probe` НЕ персоналізуються (стейтлес).
- Не чіпати `src/lib/i18n/*` крім додавання нових ключів, не чіпати тему/фільтри.

## Верифікація (обов'язково, живий сервер PORT=3300 npm run dev, потім убити)

- `GET /api/settings` без header → як раніше (owner, telegram.env:true локально).
- `GET /api/settings` з `x-user-id: test-uid-12345678` → telegram.env:false (не owner).
- `PUT /api/state` з uid і body → без KV `{enabled:false}` (ок).
- `GET /api/cron` → далі працює (owner-гілка з env-конфігом).
- tsc, тести, build — чисто.
