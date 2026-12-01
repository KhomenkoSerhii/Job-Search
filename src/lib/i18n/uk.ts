// Канонічний (джерело) словник — українська. Плоскі крапкові ключі.
// en.ts має містити той самий набір ключів (повний переклад).
const uk: Record<string, string> = {
  // ---- app shell ----
  "app.title": "Job Search Builder",
  "app.subtitle":
    "Вибери платформи й параметри — інструмент згенерує Google-запити й відкриє їх, або витягни вакансії напряму через API. Вибір зберігається в браузері.",
  "sections.inbox": "Вхідні",
  "sections.board": "Борд",
  "sections.search": "Пошук",
  "sections.monitor": "Монітор",
  "views.direct": "Прямі",
  "views.startups": "Стартапи",
  "views.feed": "Стрічка",
  "views.kanban": "Канбан",
  "views.applications": "Заявки",
  "views.google": "Google",
  "views.jobs": "Job-борди",
  "views.threads": "Threads",
  "nav.resources": "Ресурси",
  "nav.settings": "Налаштування",
  "theme.toggle.toLight": "Світла тема",
  "theme.toggle.toDark": "Темна тема",
  "panel.collapse": "Згорнути",
  "panel.expand": "Розгорнути",
  "nav.feedback": "Повідомити про проблему",
  "nav.terms": "Умови",
  "nav.privacy": "Конфіденційність",
  "legal.back": "Назад до застосунку",
  "legal.updated": "Оновлено",
  "lang.ua": "UA",
  "lang.en": "EN",

  // ---- tabs ----
  "tabs.google": "Google-пошук",
  "tabs.jobs": "Вакансії",
  "tabs.board": "Дошка",
  "tabs.resources": "Ресурси",
  "tabs.threads": "Threads",

  // ---- ProductTour (driver.js) ----
  "tour.start": "Показати тур",
  "tour.next": "Далі",
  "tour.prev": "Назад",
  "tour.done": "Готово",
  "tour.progress": "{{current}} з {{total}}",

  "tour.welcome.title": "Вітаю в Job Search Builder",
  "tour.welcome.body":
    "Інструмент для пошуку роботи: генерує Google-запити, витягує вакансії через API, оцінює їх релевантність через AI і веде дошку відгуків. Пройдімо 8 кроків - це швидко.",
  "tour.lang.title": "Мова інтерфейсу",
  "tour.lang.body": "Перемикай між українською та англійською в будь-який момент. Вибір зберігається в браузері.",
  "tour.google.title": "Google-пошук",
  "tour.google.body":
    "Складає булеві запити з ключових слів, мінус-слів і фільтра дати, а тоді відкриває їх по вибраних платформах. Найшвидший спосіб почати без жодних налаштувань.",
  "tour.jobs.title": "Вакансії та AI-оцінка",
  "tour.jobs.body":
    "Тягне вакансії напряму через API, фільтрує їх, і оцінює відповідність твоєму профілю через AI - з коротким поясненням, чому саме така оцінка.",
  "tour.board.title": "Дошка відгуків",
  "tour.board.body":
    "Канбан для твоїх заявок: перетягуй картки між колонками, щоб не губити, кому вже відписав і на якому ти етапі.",
  "tour.resources.title": "Ресурси",
  "tour.resources.body": "Добірка джоб-бордів і корисних посилань для пошуку роботи, зокрема українських.",
  "tour.settings.title": "Налаштування",
  "tour.settings.body":
    "Тут живе головне: профіль кандидата (його читає AI-оцінка), підключення Telegram-бота для нових вакансій, а також тема й акцентний колір.",
  "tour.feedback.title": "Щось зламалось?",
  "tour.feedback.body":
    "Кидай issue сюди. Тур можна перезапустити в будь-який момент кнопкою зі знаком питання. Успіхів у пошуку!",

  // ---- GoogleTab ----
  "google.searchTitle": "Пошук у Google",
  "google.dateNoteSummary": "Про фільтр дати",
  "google.paramsTitle": "Параметри пошуку",
  "google.keywordsLabel": "Ключові слова (ролі, через OR)",
  "google.syncFromFilters": "з фільтрів вкладки Вакансії",
  "google.syncFromFiltersTitle": "Взяти ключові слова з фільтрів API-вкладки",
  "google.excludeLabel": "Виключити (мінус-слова)",
  "google.locationLabel": "Локація / додаткові слова",
  "google.dateLabel": "Опубліковано (фільтр дати)",
  "google.date.any": "За будь-який час",
  "google.date.24h": "Останні 24 години",
  "google.date.3d": "Останні 3 дні",
  "google.date.week": "Останній тиждень",
  "google.date.month": "Останній місяць",
  "google.intitleLabel": "Ключові слова лише в заголовку (intitle:)",
  "google.expandLocLabel": "Локації → країни Європи (замість поля)",
  "google.combinedLabel": "Один запит по всіх вибраних",
  "google.dateNotePrefix": "Дата додається оператором",
  "google.dateNoteSuffix":
    "прямо в запит — його видно й можна редагувати. Google все одно спирається на власну дату індексації сторінки; точна дата публікації — у вкладці",
  "google.platformsTitle": "Платформи / ATS",
  "google.actionTitle": "Запити",
  "google.openAll": "Відкрити пошук (нова вкладка)",
  "google.orClickBelow": "або відкрий потрібні праворуч →",
  "google.wordsWarning":
    "У запиті {n} слів — Google враховує лише ~32, хвіст буде проігноровано. Прибери частину платформ/ключових слів.",
  "google.weakIndexWarning":
    "{name} слабко індексується — з фільтром «{date}» можливий нуль результатів. Запасний варіант («{fallback}») нижче:",
  "google.fallbackTag": "запасний",
  "google.diagnosticTag": "діагностика",
  "google.apiTitle": "Хочеш точніше? (API-версія)",
  "google.apiTextPrefix":
    "Google-пошук по ATS шумний і з неточною датою. Перемкнись на вкладку",
  "google.apiTextSuffix":
    "— вона тягне вакансії напряму з JSON API Ashby / Lever / Greenhouse / SmartRecruiters, з реальною датою публікації та точними локаціями.",
  "google.noPlatform": "Обери хоча б одну платформу",
  "google.bing": "Bing",
  "google.bingTitle": "Той самий запит у Bing",
  "google.ddg": "DDG",
  "google.ddgTitle": "Той самий запит у DuckDuckGo",
  "google.copyLinkTitle": "Копіювати лінк",
  "google.openedToday": "сьогодні {time}",

  // ---- Filters ----
  "filters.title": "Фільтри",
  "filters.presetsLabel": "Пресети:",
  "filters.presetStrict": "Строгий (7 дн, назва, Європа)",
  "filters.presetWide": "Широкий (будь-коли, з описом)",
  "filters.keywordsLabel": "Ключові слова в назві (через кому, порожньо = всі)",
  "filters.regionsLabel": "Локації (через кому, порожньо = всі)",
  "filters.daysLabel": "Опубліковано за останні",
  "filters.days.any": "Будь-коли",
  "filters.days.24h": "24 години",
  "filters.days.3d": "3 дні",
  "filters.days.7d": "7 днів",
  "filters.days.14d": "14 днів",
  "filters.days.30d": "30 днів",
  "filters.days.90d": "90 днів",
  "filters.remoteOnly": "Лише remote",
  "filters.searchDesc": "Шукати ключові слова і в описі",
  "filters.withSalary": "Лише з зарплатою",

  // ---- JobsTab ----
  "jobs.formatsSummary": "Формати",
  "jobs.searchTitle": "Пошук вакансій",
  "jobs.companiesTitle": "Компанії",
  "jobs.companiesLabel": "Список компаній (одна на рядок: платформа:slug)",
  "jobs.formatsNoteHtml":
    'Формати: <b>ashby:</b>slug з jobs.ashbyhq.com/<b>slug</b> · <b>lever:</b>slug з jobs.lever.co/<b>slug</b> · <b>greenhouse:</b>slug з boards.greenhouse.io/<b>slug</b> · <b>smartrecruiters:</b>slug з jobs.smartrecruiters.com/<b>Slug</b> · <b>workable:</b>slug з apply.workable.com/<b>slug</b> · <b>bamboohr:</b>slug з <b>slug</b>.bamboohr.com · <b>workday:</b>tenant.wd5/SiteName з <b>tenant</b>.<b>wd5</b>.myworkdayjobs.com/<b>SiteName</b>. Рядки, що починаються з #, ігноруються.',
  "jobs.boardsLabel": "Джоб-борди",
  "jobs.resultsTitle": "Результати",
  "jobs.load": "Завантажити",
  "jobs.ws.ua": "🇺🇦 Українські",
  "jobs.ws.global": "🌍 Світові",
  "jobs.aiScoreButton": "AI-оцінка",
  "jobs.aiScoreSelected": "AI-оцінка ({n})",
  "jobs.clearSelection": "Зняти вибір",
  "jobs.noSelection": "Познач вакансії чекбоксами — оцінюються лише вибрані.",
  "jobs.tooManySelected":
    "Вибрано {n} — за раз можна оцінити не більше {max} (ліміт токенів Groq). Зніми зайві.",
  "jobs.scoring": "Оцінюю…",
  "jobs.viewLabel": "Показати вакансії",
  "jobs.view.all": "Всі (без прихованих)",
  "jobs.view.new": "Нові",
  "jobs.view.star": "Обрані",
  "jobs.view.applied": "Відгуки",
  "jobs.view.hidden": "Приховані",
  "jobs.shown": "показано {n} з {m}",
  "jobs.syncCloud": "синхронізовано",
  "jobs.syncLocal": "локально (без KV)",
  "jobs.noneMatched":
    "Нічого не пройшло фільтри — спробуй розширити локації, прибрати «лише remote» або збільшити період.",
  "jobs.emptyCompanies": "Список компаній порожній і борди не вибрані.",
  "jobs.cacheShown":
    "Показано кеш від минулого завантаження ({age} тому). Натисни «Завантажити», щоб оновити; пошук в описах працює лише зі свіжими даними.",
  "jobs.cacheLessHour": "менш як годину",
  "jobs.cacheHoursAgo": "{hours} год.",
  "jobs.loading": "Завантажую…",
  "jobs.loadingProgress": "Завантажую… {done}/{total} джерел",
  "jobs.loadError": "Помилка завантаження: {msg}",
  "jobs.fetched":
    "Отримано {count} вакансій з {sources} джерел. Нових з минулого разу: {newCount}.",
  "jobs.filteredOut": " Відсіяли — {breakdown}.",
  "jobs.fetchErrorsHeader": "Помилки:",
  "jobs.scored": "Оцінено {count} вакансій.",
  "jobs.aiError": "Помилка AI-оцінки: {msg}",
  "jobs.httpError": "HTTP помилка",
  "jobs.aiUnavailable": "AI-скоринг недоступний (немає ключа).",

  // ---- CompanyProbe ----
  "probe.checking": "Перевіряю «{slug}» на всіх платформах…",
  "probe.notFound":
    "«{slug}» не знайдено на Ashby/Lever/Greenhouse/Workable/SmartRecruiters. Спробуй інший варіант написання (без пробілів, дефіси) або подивись URL на сторінці careers компанії.",
  "probe.error": "Помилка перевірки: {msg}",
  "probe.placeholder": "Назва компанії — перевірю на всіх платформах (Enter)",
  "probe.findButton": "Знайти ATS",
  "probe.foundCount": "{count} вакансій",
  "probe.addButton": "додати",

  // ---- JobsTable ----
  "table.statusNone": "—",
  "table.status.star": "обране",
  "table.status.hidden": "приховане",
  "table.status.applied": "відгукнувся",
  "table.status.screening": "скринінг",
  "table.status.interview": "інтерв'ю",
  "table.status.offer": "офер",
  "table.status.rejected": "відмова",
  "table.sortLabel": "Сортування:",
  "table.sortDate": "дата",
  "table.sortRelevance": "за релевантністю",
  "table.colDate": "Дата",
  "table.colCompany": "Компанія",
  "table.colTitle": "Вакансія",
  "table.colLocations": "Локації",
  "table.colSalary": "$",
  "jobs.col.reviews": "Відгуки",
  "jobs.reviews.gd": "Відгуки на Glassdoor",
  "jobs.reviews.levels": "Зарплати на Levels.fyi",
  "jobs.reviews.google": "Пошук відгуків у Google",
  "jobs.reviews.gdShort": "GD",
  "jobs.reviews.levelsShort": "L.fyi",
  "table.selectAll": "Вибрати всі на сторінці",
  "table.selectRow": "Вибрати «{title}» для AI-оцінки",
  "table.colStatus": "Статус",
  "table.colActions": "Дії",
  "table.open": "Відкрити",
  "table.noteLabel": "Нотатка",
  "table.remindLabel": "Нагадати",
  "table.save": "Зберегти",
  "table.cancel": "Скасувати",
  "table.today": "сьогодні",
  "table.yesterday": "вчора",
  "table.daysAgo": "{n} дн.",
  "table.noteTitle": "Нотатка / нагадування",
  "table.followupPastTitle": "Час нагадування настав",
  "table.remoteTag": "remote",
  "table.newTag": "new",
  "table.viewTitle": "Переглянути вакансію",
  "table.showMore": "Показати ще 100 ({n} приховано)",

  // ---- JobViewModal ----
  "jobView.aiVerdict": "Оцінка AI",
  "jobView.descriptionStripped":
    "Опис доступний лише для щойно завантажених вакансій — кешовані записи не зберігають повний текст. Натисни «Завантажити» на вкладці «Вакансії», щоб оновити.",
  "jobView.coverLetter.title": "Супровідний лист",
  "jobView.coverLetter.button": "Cover letter",
  "jobView.coverLetter.loading": "Генерую…",
  "jobView.coverLetter.copy": "Копіювати",
  "jobView.coverLetter.copied": "Скопійовано",
  "jobView.coverLetter.error": "Не вдалося згенерувати лист",

  // ---- BoardTab ----
  "board.col.star": "Обране",
  "board.col.applied": "Відгук",
  "board.col.screening": "Скринінг",
  "board.col.interview": "Інтерв'ю",
  "board.col.offer": "Офер",
  "board.col.rejected": "Відмова",
  "board.empty":
    "Тут з'являться картки вакансій — познач вакансію зіркою на вкладці «Вакансії», щоб додати її на дошку.",
  "board.emptyColumn": "—",
  "board.addJob": "Додати вакансію",
  "board.stats.total": "Відстежується: {n}",
  "board.stats.appliedWeek": "Відгуків цього тижня: {n}",
  "board.stats.conversion":
    "Конверсія: скринінг {screening} · інтерв'ю {interview} · офер {offer}",
  "board.tile.total": "Відстежується",
  "board.tile.appliedWeek": "Відгуків за тиждень",
  "board.tile.screening": "До скринінгу",
  "board.tile.interview": "До інтерв'ю",
  "board.tile.offer": "До офера",

  // ---- JobModal ----
  "job.company": "Компанія",
  "job.title": "Назва вакансії",
  "job.description": "Опис вакансії",
  "job.column": "Колонка / статус",
  "job.note": "Нотатка",
  "job.followup": "Нагадати",
  "job.save": "Зберегти",
  "job.delete": "Видалити",
  "job.deleteConfirm": "Підтвердити видалення?",
  "job.open": "Відкрити вакансію",
  "job.createTitle": "Нова вакансія",
  "job.editTitle": "Редагувати вакансію",
  "job.required": "Компанія та назва вакансії обов'язкові",
  "job.discard": "Скасувати",

  // ---- SettingsModal ----
  "settings.title": "Налаштування",
  "settings.close": "Закрити",
  "settings.section.theme": "Тема",
  "settings.section.telegram": "Telegram-бот",
  "settings.section.profile": "Профіль кандидата",
  "settings.section.help": "Довідка",
  "settings.theme.mode": "Режим",
  "settings.theme.auto": "Авто",
  "settings.theme.light": "Світла",
  "settings.theme.dark": "Темна",
  "settings.theme.accent": "Акцентний колір",
  "settings.theme.customColor": "Довільний колір",
  "settings.telegram.statusEnv": "Через env",
  "settings.telegram.statusKvConfig": "Через налаштування",
  "settings.telegram.statusKv": "KV",
  "settings.telegram.statusAi": "AI",
  "settings.telegram.chatIdMasked": "chat_id",
  "settings.telegram.tokenLabel": "Токен бота",
  "settings.telegram.tokenPlaceholder": "Вставити токен від @BotFather",
  "settings.telegram.chatIdLabel": "Chat ID",
  "settings.telegram.chatIdPlaceholder": "напр. 123456789",
  "settings.telegram.save": "Зберегти",
  "settings.telegram.saving": "Зберігаю…",
  "settings.telegram.needKv": "Потрібен KV (Vercel → Storage → Upstash Redis)",
  "settings.telegram.noKvDeploy":
    "На цьому деплої KV не підключений — налаштування бота недоступні.",
  "settings.telegram.saveSuccess": "Збережено",
  "settings.telegram.test": "Тест",
  "settings.telegram.testing": "Надсилаю…",
  "settings.telegram.testTitle": "Надіслати тестове повідомлення в налаштований бот",
  "settings.telegram.testSent": "Тестове повідомлення надіслано — перевір Telegram",
  "settings.telegram.saveSuccessWebhook": "Збережено. Вебхук зареєстровано автоматично — кнопки в Telegram працюватимуть.",
  "settings.telegram.saveSuccessWebhookFailed": "Збережено, але вебхук зареєструвати не вдалося — кнопки в Telegram можуть не працювати.",
  "settings.telegram.saveErrorGeneric": "Помилка збереження",
  "settings.telegram.howToTitle": "Як створити бота",
  "settings.telegram.howTo.step1":
    "Напиши @BotFather у Telegram → команда /newbot → скопіюй токен і встав його сюди.",
  "settings.telegram.howTo.step2":
    "Дізнайся свій chat_id через @userinfobot — напиши йому будь-що, він відповість твоїм ID.",
  "settings.telegram.howTo.step3":
    "Вебхук для кнопок реєструється автоматично при збереженні токена. Якщо кнопки не працюють — зареєструй руками (команда нижче, встав свій токен і секрет деплою):",
  "settings.telegram.howTo.note":
    "Дайджест надсилається 3 рази на день і показує лише нові вакансії.",
  "settings.profile.statusLabel": "Профіль",
  "settings.profile.placeholder":
    "Напр.: Senior Frontend Engineer, 7+ років, React/TypeScript/Next.js/Node.js. Лише remote з України (Ukraine, Poland, Europe, EMEA), рівень senior. Не цікавить: junior/інтернатури, on-site поза Україною, чистий бекенд, QA, менеджерські ролі без хендз-он коду.",
  "settings.profile.hint":
    "Використовується для AI-оцінки вакансій (AI-оцінка).",
  "settings.help.tipUsdt": "На чай (USDT TRC-20):",
  "settings.help.tipCopy": "Скопіювати адресу",
  "settings.help.tipJar": "Пригостити кавою",
  "settings.unknown": "—",
  "settings.digest.keywordsLabel": "Ключові слова дайджесту",
  "settings.digest.regionsLabel": "Регіони дайджесту",
  "settings.digest.hint": "порожньо = глобальні дефолти",
  "settings.digest.companiesLabel": "Мої компанії дайджесту",
  "settings.digest.companiesPlaceholder":
    "platform:slug, по одному на рядок або через кому, до 30. Порожньо = глобальний список компаній за замовчуванням.",
  "settings.digest.companiesHint":
    "порожньо = глобальний список компаній; формат той самий, що й у вкладці «Вакансії» (platform:slug)",
  "settings.telegram.digestLabel": "Дайджест",
  "settings.telegram.digestActive": "активний",
  "settings.telegram.digestPausedLabel": "призупинено",
  "settings.telegram.pause": "Призупинити дайджест",
  "settings.telegram.resume": "Відновити дайджест",
  "settings.telegram.pauseToggling": "Оновлюю…",
  "settings.telegram.deleteBot": "Видалити бота",
  "settings.telegram.deleteBotConfirm": "Підтвердити видалення бота?",
  "settings.telegram.deleteBotSuccess": "Бот видалений, вебхук відкликано",
  "settings.help.export": "Експорт даних",
  "settings.help.import": "Імпорт",
  "settings.help.importSuccess": "імпортовано {n} записів",
  "settings.help.importError": "Помилка імпорту — перевір формат файлу",

  // ---- Company catalog packs ----
  "catalog.pack.uaProduct": "🇺🇦 Українські продукти",
  "catalog.pack.uaFriendly": "UA-friendly (remote)",
  "catalog.pack.uaServices": "🇺🇦 UA IT-послуги",
  "catalog.pack.euRemote": "Remote-friendly (EU)",
  "catalog.pack.aiCompanies": "AI companies",
  "catalog.pack.greatStartups": "Great startups",

  // ---- ResourcesTab ----
  "resources.filterAll": "Всі",
  "resources.favourites": "Улюблені",
  "resources.favouriteAdd": "Додати до улюблених",
  "resources.favouriteRemove": "Прибрати з улюблених",
  "resources.free": "безкоштовно",
  "resources.cat.aggregators": "Агрегатори й пошуковики",
  "resources.cat.remote": "Remote-борди",
  "resources.cat.ukraine": "Український ринок",
  "resources.cat.startups": "Стартапи",
  "resources.cat.salary": "Дані про зарплати й компанії",
  "resources.tag.aggregator": "агрегатор",
  "resources.tag.europe": "Європа",
  "resources.tag.in-app": "в апці",
  "resources.tag.remote": "remote",
  "resources.tag.salary-data": "зарплати",
  "resources.tag.startups": "стартапи",
  "resources.tag.ukraine": "Україна",
  "resources.desc.hiring-cafe":
    "Пошуковик, що індексує вакансії напряму з тисяч ATS-бордів (Ashby, Greenhouse, Lever та ін.) — найближчий аналог вкладки «Вакансії» цього застосунку, але з ширшим охопленням і гнучкими фільтрами.",
  "resources.desc.jobanni":
    "Агрегатор, що індексує вакансії напряму з систем найму компаній (без посередників і платних місць у видачі), оновлення щогодини — можна шукати за посадою, локацією й форматом роботи.",
  "resources.desc.simplify":
    "Агрегований пошук вакансій плюс розширення-автозаповнювач для відгуків і трекер статусів — зручно для масової подачі, хоч автозаповнення інколи плутає поля складних форм.",
  "resources.desc.linkedin":
    "Базовий інструмент — тут варто налаштувати сповіщення за ключовими словами; частина вакансій дублюється з інших джерел, а якість підбору залежить від профілю.",
  "resources.desc.indeed":
    "Найбільший обсяг вакансій серед агрегаторів, але й найбільше шуму — старі, дубльовані чи вже закриті оголошення трапляються часто.",
  "resources.desc.otta":
    "Курований підбір вакансій у tech зі скороченими анкетами й акцентом на стартапи — менший обсяг, зате вища релевантність, ніж в Indeed.",
  "resources.desc.wttj":
    "Європейський (спершу франкоцентричний, тепер ширше) job-борд з акцентом на культуру компанії — особливо сильний у Франції, Бенілюксі та частині решти Європи.",
  "resources.desc.remotive":
    "Remote-борд, уже вбудований у вкладку «Вакансії» цього застосунку — сюди варто заходити лише для ручного перегляду поза фільтрами.",
  "resources.desc.remoteok":
    "Ще один remote-борд з автопідвантаженням у вкладку «Вакансії» — на сайті продають платні «featured»-місця, що іноді підіймають менш релевантні вакансії нагору.",
  "resources.desc.weworkremotely":
    "Один з найстаріших remote-бордів з великою аудиторією — розміщення платне для роботодавця, що трохи відсіює найслабші оголошення.",
  "resources.desc.himalayas":
    "Remote-борд з детальними профілями компаній (політика щодо remote, часові пояси) — менший обсяг, зате прозоріші умови.",
  "resources.desc.workingnomads":
    "Нішевий remote-борд — вакансій приблизно на порядок менше, ніж на великих агрегаторах, зате й менше шуму.",
  "resources.desc.remoterocketship":
    "Агрегатор remote-вакансій із потужними фільтрами (роль, стек, часовий пояс, віза/локація). Частина фільтрів і щоденні алерти — за платною підпискою, база доступна безкоштовно.",
  "resources.desc.workable-search":
    "Пошук по всіх вакансіях, розміщених на Workable, з фільтрами за датою публікації й типом зайнятості — лінк вище вже налаштований на «за останній день, remote».",
  "resources.desc.dou":
    "Головний борд для українського IT-ринку, вже підключений через RSS у вкладці «Вакансії» — на сайті також живе спільнота (форум, статті).",
  "resources.desc.djinni":
    "Анонімний профіль — рекрутери самі пишуть тобі, а не навпаки; must-have для українських розробників, які хочуть менш активного пошуку.",
  "resources.desc.nofluffjobs":
    "Кожна вакансія обов'язково з вилкою зарплати — зручно для швидкого скринінгу; орієнтований на Польщу та Центральну Європу.",
  "resources.desc.workatastartup":
    "Офіційний job-борд Y Combinator — подача напряму фаундерам YC-стартапів, без рекрутерів-посередників; лише компанії, що пройшли YC.",
  "resources.desc.wellfound":
    "Колишній AngelList Talent — великий каталог стартапів з публічними діапазонами зарплат і опціонів, але й чимало неактивних вакансій.",
  "resources.desc.levelsfyi":
    "Дані про зарплати за рівнями у великих tech-компаніях на основі само-звітів користувачів — корисно для переговорів про офер, хоч дрібні компанії покриті слабо.",
  "resources.desc.glassdoor":
    "Відгуки співробітників і зарплатні дані у великому обсязі, але з нерівною достовірністю — трапляються як накручені, так і застарілі відгуки.",
  "resources.desc.dou-salary":
    "Регулярне зарплатне опитування спільноти DOU за ролями й рівнями в українському IT — орієнтир саме для локального ринку.",

  // ---- Threads search ----
  "threads.placeholder": "Ключові слова, напр. \"шукаємо frontend розробника\"",
  "threads.note": "Threads показує результати пошуку лише тим, хто залогінений, тому пошук відкривається у твоєму браузері, а не виконується тут. Google знаходить старіші пости й фільтрує за датою.",
  "threads.presets": "Ідеї:",
  "threads.openThreads": "Шукати в Threads",
  "threads.openRecent": "Threads: найновіші",
  "threads.googleDay": "Google: за добу",
  "threads.googleWeek": "Google: за тиждень",
  "threads.googleMonth": "Google: за місяць",
};

export default uk;
