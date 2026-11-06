# Українські компанії: як завантажити списком

> **Розширена база від 14.09.2026:** [каталог роботодавців із DOU та IT-асоціацій](../research/ua-companies/README.md), [CSV](../research/ua-companies/companies.csv). Це окрема база для подальшого підключення кар’єрних сторінок; паки ATS нижче охоплюють лише частину компаній.

> Вкладка **Jobs** поділена на два робочі простори — 🇺🇦 **Українські** та
> 🌍 **Світові** (перемикач угорі). Кожен має власний список компаній/бордів,
> фільтри й кеш вакансій. UA-простір за замовчуванням підвантажує паки нижче
> («UA продукти» + «UA IT-послуги») і борд DOU. Логіка поділу — у
> `src/lib/workspace.ts`.


Замість того щоб ходити на career-сторінку кожної компанії, використай два
готові паки в **Jobs → «Компанії»**: тиснеш одну кнопку — усі компанії пака
додаються в текстове поле, далі **Load** тягне їхні вакансії напряму через
ATS-API (без переходу на сайти).

## Пак «🇺🇦 Українські продукти»

UA / UA-founded продуктові компанії, у яких ATS-борд віддає вакансії по API.
Кожен slug перевірено live (повертає jobs > 0) на дату оновлення.

| Компанія | slug | Профіль |
|---|---|---|
| Ajax Systems | `lever:ajax` | ~200 вакансій, є Senior Front End (React) |
| Preply | `ashby:preply` | fullstack (часто back-heavy) |
| Solidgate | `ashby:solidgate` | fintech, є Frontend Engineer |
| Restream | `ashby:restream` | є Frontend (Studio / Upload & Stream) |
| Genesis | `ashby:genesis` | великий холдинг |
| Headway | `ashby:headway` | Genesis, є Fullstack |
| Universe | `ashby:universe` | Genesis |
| OBRIO | `ashby:obrio` | Genesis |
| Holywater | `ashby:holywater` | є React Native (AI-First) |
| People.ai | `lever:people-ai` | UA-founded |
| ELEKS | `lever:eleks` | сервісна, багато ролей |
| Intellias | `lever:intellias` | є Senior JS (Angular) |
| Laba | `workable:laba` | edtech |
| GitLab | `greenhouse:gitlab` | UA-founded, є Fullstack |
| PandaDoc | `greenhouse:pandadoc` | UA-founded |
| airSlate | `lever:airslate` | UA-founded (ті ж засновники, що PandaDoc) |

## Пак «🇺🇦 UA IT-послуги»

Українські аутсорс / IT-service компанії (Clutch-стиль). Знайдені офлайн-детектом
ATS по великому списку (`scratchpad/enrich.mjs`): ~28% компаній (39/141) реально
віддають вакансії через API — решта тримає їх у власному HTML.

| Компанія | slug | Профіль |
|---|---|---|
| N-iX | `greenhouse:nix` | ~186 вакансій, **~30 фронтенд** (React+Next.js) |
| Dev-Pro | `workable:devpro` | ~86 вакансій |
| ELEKS | `lever:eleks` | багато ролей |
| Intellias | `lever:intellias` | є Senior JS (Angular) |
| Innovecs | `greenhouse:innovecs` | є Senior Full Stack |
| Symphony Solutions | `greenhouse:symphony` | ~18 вакансій |
| Railsware | `greenhouse:railsware` | є Senior Full-Stack (TS) |
| Sigma Software | `smartrecruiters:Sigmasoftware` | SmartRecruiters-борд |

## Пак «UA-friendly (remote)»

Глобальні продукти, що активно наймають remote з України.

| Компанія | slug | Профіль |
|---|---|---|
| Binance | `lever:binance` | ~20 FE/fullstack вакансій |
| Remote.com | `greenhouse:remotecom` | remote-first за визначенням |
| Ramp | `ashby:ramp` | є Software Engineer, Frontend |
| Turing | `greenhouse:turing` | remote-контракти |
| Toptal | `lever:toptal` | remote-мережа |
| Andela | `ashby:andela` | є Staff Fullstack |
| Sift | `ashby:sift` | є Full-Stack Engineer |

## Чому не «напряму скрейпити сайти компаній / Clutch»

Перевірено фактично:
- **Власні career-сайти** (MacPaw, YouScan, Petcube, Boosta, Sombra, Readdle,
  Uklon, Jooble, Mate) рендерять вакансії у серверному HTML — без публічного
  JSON-API. Витяг = HTML-скрейпінг, окремий крихкий парсер на кожен сайт.
- **DOU per-company фід не існує** — `?company=` ігнорується (повертає загальний
  фід). Є лише категорійний фід (уже інтегрований) + HTML-сторінки компаній.
- **robota.ua** має API-хост, але endpoint-и закриті (403), потрібен реверс.
- **Clutch** за Cloudflare — серверний fetch дає 403, браузер проходить через
  раз; до того ж дає *назви компаній, а не джоби*, тож головну проблему
  (компанія → її ATS → вакансії) не розвʼязує. Застосунок на serverless-fetch
  не може запускати headless-браузер у рантаймі.

Тому робочий підхід — **офлайн-детект ATS раз** (`scratchpad/enrich.mjs`:
береш список компаній → сніфиш ATS-сигнатуру на career-сторінці → верифікуєш
API → отримуєш `platform:slug`) і **запікаєш знахідки в пак**. Рантайм лишається
чистим (лише ATS/board-API), крихка частина робиться офлайн. Щоб розширити
покриття — додай назви в `enrich.mjs` і перезапусти.

## Флагмани поза ATS-API (прямі лінки)

Ці компанії тримають вакансії на власних career-сайтах / Robota.ua / DOU —
через API їх не витягнути, тож заходити доводиться напряму. Їхні
**фронтенд-вакансії частково ловить борд-джерело DOU** (галочка «DOU» у списку
джерел на вкладці Jobs), але для повного огляду — прямі посилання:

- **Grammarly** — https://www.grammarly.com/jobs · [DOU](https://jobs.dou.ua/companies/grammarly/)
- **MacPaw** — https://macpaw.com/careers · [DOU](https://jobs.dou.ua/companies/macpaw/)
- **Uklon** — [DOU](https://jobs.dou.ua/companies/uklon/vacancies/)
- **monobank / Fintech Band** — [DOU](https://jobs.dou.ua/companies/fintech-band/)
- **YouScan** — https://youscan.io/careers/
- **Netpeak Group** — [DOU](https://jobs.dou.ua/companies/netpeak/)
- **Boosta** — https://boosta.biz/vacancies/
- **Genesis (холдинг)** — [DOU](https://jobs.dou.ua/companies/genesis-technology-partners/)
- **Reface / Neocore** — [DOU](https://jobs.dou.ua/companies/reface/)
- **Petcube** — https://petcube.com/careers/
- **Competera** — https://competera.ai/company/careers
- **Sombra** — https://sombrainc.com/careers
- **Wix (Kyiv R&D)** — https://www.wix.com/jobs
- **Sigma Software** — [DOU](https://jobs.dou.ua/companies/sigma-software/)

## Агрегатори (борд-джерела в UA-просторі)

Обидва підключені як борди в 🇺🇦-просторі (галочки DOU + Djinni, увімкнені за
замовчуванням), тягнуться через RSS у `src/lib/fetchers/`:

- **DOU** — `jobs.dou.ua/vacancies/feeds/?category=Front End` (RSS, свіжий).
- **Djinni** — `djinni.co/jobs/rss/?primary_keyword=…`; фетчер зливає стрічки
  JavaScript / React.js / Node.js / Fullstack. RSS не віддає компанію й
  локацію, тому company = «Djinni», локація тегується ринком (Ukraine) + Remote
  за детектом. Це головне джерело «отримати першим» після прямих ATS.

> Транзієнтні мережеві збої (напр. `api.lever.co` періодично рве зʼєднання при
> паралельному завантаженні 20+ джерел) гасяться одним ретраєм у
> `fetchJson`/`fetchText` — тому окремі джерела більше не падають хибно.

> Перевіряй slug періодично: ATS-борди перейменовують і закривають.
> Скрипти перевірки — у scratchpad (`probe*.mjs`), логіка ідентична фетчерам у
> `src/lib/fetchers/`.
