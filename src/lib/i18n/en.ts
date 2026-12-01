// English dictionary — full translation, same flat dot-keys as uk.ts.
const en: Record<string, string> = {
  // ---- app shell ----
  "app.title": "Job Search Builder",
  "app.subtitle":
    "Pick platforms and parameters — the tool generates Google searches and opens them, or pulls jobs directly via API. Your choices are saved in the browser.",
  "sections.inbox": "Inbox",
  "sections.board": "Board",
  "sections.search": "Search",
  "sections.monitor": "Monitor",
  "views.direct": "Direct",
  "views.startups": "Startups",
  "views.feed": "Feed",
  "views.kanban": "Kanban",
  "views.applications": "Applications",
  "views.google": "Google",
  "views.jobs": "Job boards",
  "views.threads": "Threads",
  "nav.resources": "Resources",
  "nav.settings": "Settings",
  "theme.toggle.toLight": "Switch to light theme",
  "theme.toggle.toDark": "Switch to dark theme",
  "panel.collapse": "Collapse",
  "panel.expand": "Expand",
  "nav.feedback": "Report an issue",
  "nav.terms": "Terms",
  "nav.privacy": "Privacy",
  "legal.back": "Back to the app",
  "legal.updated": "Last updated",
  "lang.ua": "UA",
  "lang.en": "EN",

  // ---- tabs ----
  "tabs.google": "Google search",
  "tabs.jobs": "Jobs",
  "tabs.board": "Board",
  "tabs.resources": "Resources",
  "tabs.threads": "Threads",

  // ---- ProductTour (driver.js) ----
  "tour.start": "Show the tour",
  "tour.next": "Next",
  "tour.prev": "Back",
  "tour.done": "Done",
  "tour.progress": "{{current}} of {{total}}",

  "tour.welcome.title": "Welcome to Job Search Builder",
  "tour.welcome.body":
    "A job hunting toolkit: it builds Google searches, pulls jobs through APIs, scores how well they match you using AI, and tracks your applications on a board. Eight quick steps.",
  "tour.lang.title": "Interface language",
  "tour.lang.body": "Switch between Ukrainian and English at any time. Your choice is saved in the browser.",
  "tour.google.title": "Google search",
  "tour.google.body":
    "Builds boolean queries from keywords, minus words and a date filter, then opens them across the platforms you pick. The fastest way to start with no setup at all.",
  "tour.jobs.title": "Jobs and AI scoring",
  "tour.jobs.body":
    "Pulls jobs straight from APIs, filters them, and scores each one against your profile with AI - including a short explanation of why it scored that way.",
  "tour.board.title": "Application board",
  "tour.board.body":
    "A kanban for your applications: drag cards between columns so you never lose track of who you replied to and what stage you are at.",
  "tour.resources.title": "Resources",
  "tour.resources.body": "A curated list of job boards and useful links, including Ukrainian ones.",
  "tour.settings.title": "Settings",
  "tour.settings.body":
    "The important stuff lives here: your candidate profile (the AI scoring reads it), the Telegram bot connection for new jobs, plus theme and accent colour.",
  "tour.feedback.title": "Something broken?",
  "tour.feedback.body":
    "File an issue here. You can replay this tour any time with the question mark button. Good luck with the search!",

  // ---- GoogleTab ----
  "google.searchTitle": "Google search",
  "google.dateNoteSummary": "About date filters",
  "google.paramsTitle": "Search parameters",
  "google.keywordsLabel": "Keywords (roles, joined by OR)",
  "google.syncFromFilters": "from the Jobs tab filters",
  "google.syncFromFiltersTitle": "Pull keywords from the API tab's filters",
  "google.excludeLabel": "Exclude (minus words)",
  "google.locationLabel": "Location / extra words",
  "google.dateLabel": "Published (date filter)",
  "google.date.any": "Any time",
  "google.date.24h": "Last 24 hours",
  "google.date.3d": "Last 3 days",
  "google.date.week": "Last week",
  "google.date.month": "Last month",
  "google.intitleLabel": "Keywords in title only (intitle:)",
  "google.expandLocLabel": "Locations → European countries (instead of the field)",
  "google.combinedLabel": "One query for all selected",
  "google.dateNotePrefix": "The date is added via the",
  "google.dateNoteSuffix":
    "operator right in the query — you can see and edit it. Google still relies on its own page-indexing date; the exact publish date is on the",
  "google.platformsTitle": "Platforms / ATS",
  "google.actionTitle": "Queries",
  "google.openAll": "Open search (new tab)",
  "google.orClickBelow": "or open the ones you need on the right →",
  "google.wordsWarning":
    "The query has {n} words — Google only considers ~32, the rest will be ignored. Remove some platforms/keywords.",
  "google.weakIndexWarning":
    "{name} is weakly indexed — with the «{date}» filter you may get zero results. Fallback («{fallback}») below:",
  "google.fallbackTag": "fallback",
  "google.diagnosticTag": "diagnostic",
  "google.apiTitle": "Want it more precise? (API version)",
  "google.apiTextPrefix":
    "Google search over ATS sites is noisy and has an imprecise date. Switch to the",
  "google.apiTextSuffix":
    "tab — it pulls jobs directly from the Ashby / Lever / Greenhouse / SmartRecruiters JSON API, with a real publish date and precise locations.",
  "google.noPlatform": "Pick at least one platform",
  "google.bing": "Bing",
  "google.bingTitle": "Same query on Bing",
  "google.ddg": "DDG",
  "google.ddgTitle": "Same query on DuckDuckGo",
  "google.copyLinkTitle": "Copy link",
  "google.openedToday": "today {time}",

  // ---- Filters ----
  "filters.title": "Filters",
  "filters.presetsLabel": "Presets:",
  "filters.presetStrict": "Strict (7 days, title, Europe)",
  "filters.presetWide": "Wide (any time, with description)",
  "filters.keywordsLabel": "Keywords in title (comma-separated, empty = all)",
  "filters.regionsLabel": "Locations (comma-separated, empty = all)",
  "filters.daysLabel": "Published within the last",
  "filters.days.any": "Any time",
  "filters.days.24h": "24 hours",
  "filters.days.3d": "3 days",
  "filters.days.7d": "7 days",
  "filters.days.14d": "14 days",
  "filters.days.30d": "30 days",
  "filters.days.90d": "90 days",
  "filters.remoteOnly": "Remote only",
  "filters.searchDesc": "Also search keywords in the description",
  "filters.withSalary": "Only with salary",

  // ---- JobsTab ----
  "jobs.formatsSummary": "Formats",
  "jobs.searchTitle": "Job search",
  "jobs.companiesTitle": "Companies",
  "jobs.companiesLabel": "Company list (one per line: platform:slug)",
  "jobs.formatsNoteHtml":
    'Formats: <b>ashby:</b>slug from jobs.ashbyhq.com/<b>slug</b> · <b>lever:</b>slug from jobs.lever.co/<b>slug</b> · <b>greenhouse:</b>slug from boards.greenhouse.io/<b>slug</b> · <b>smartrecruiters:</b>slug from jobs.smartrecruiters.com/<b>Slug</b> · <b>workable:</b>slug from apply.workable.com/<b>slug</b> · <b>bamboohr:</b>slug from <b>slug</b>.bamboohr.com · <b>workday:</b>tenant.wd5/SiteName from <b>tenant</b>.<b>wd5</b>.myworkdayjobs.com/<b>SiteName</b>. Lines starting with # are ignored.',
  "jobs.boardsLabel": "Job boards",
  "jobs.resultsTitle": "Results",
  "jobs.load": "Load",
  "jobs.ws.ua": "🇺🇦 Ukrainian",
  "jobs.ws.global": "🌍 Global",
  "jobs.aiScoreButton": "AI score",
  "jobs.aiScoreSelected": "AI score ({n})",
  "jobs.clearSelection": "Clear selection",
  "jobs.noSelection": "Tick the jobs you want scored — only selected ones are sent.",
  "jobs.tooManySelected":
    "{n} selected — at most {max} per run (Groq token limit). Untick some.",
  "jobs.scoring": "Scoring…",
  "jobs.viewLabel": "Show jobs",
  "jobs.view.all": "All (excluding hidden)",
  "jobs.view.new": "New",
  "jobs.view.star": "Starred",
  "jobs.view.applied": "Applied",
  "jobs.view.hidden": "Hidden",
  "jobs.shown": "showing {n} of {m}",
  "jobs.syncCloud": "synced",
  "jobs.syncLocal": "local (no KV)",
  "jobs.noneMatched":
    "Nothing passed the filters — try widening locations, removing \"remote only\", or extending the period.",
  "jobs.emptyCompanies": "The company list is empty and no boards are selected.",
  "jobs.cacheShown":
    "Showing cache from the last load ({age} ago). Click \"Load\" to refresh; description search only works with fresh data.",
  "jobs.cacheLessHour": "less than an hour",
  "jobs.cacheHoursAgo": "{hours} h.",
  "jobs.loading": "Loading…",
  "jobs.loadingProgress": "Loading… {done}/{total} sources",
  "jobs.loadError": "Load error: {msg}",
  "jobs.fetched":
    "Fetched {count} jobs from {sources} sources. New since last time: {newCount}.",
  "jobs.filteredOut": " Filtered out — {breakdown}.",
  "jobs.fetchErrorsHeader": "Errors:",
  "jobs.scored": "Scored {count} jobs.",
  "jobs.aiError": "AI scoring error: {msg}",
  "jobs.httpError": "HTTP error",
  "jobs.aiUnavailable": "AI scoring unavailable (no key).",

  // ---- CompanyProbe ----
  "probe.checking": "Checking «{slug}» on all platforms…",
  "probe.notFound":
    "«{slug}» not found on Ashby/Lever/Greenhouse/Workable/SmartRecruiters. Try a different spelling (no spaces, hyphens) or check the URL on the company's careers page.",
  "probe.error": "Check error: {msg}",
  "probe.placeholder": "Company name — I'll check all platforms (Enter)",
  "probe.findButton": "Find ATS",
  "probe.foundCount": "{count} jobs",
  "probe.addButton": "add",

  // ---- JobsTable ----
  "table.statusNone": "—",
  "table.status.star": "starred",
  "table.status.hidden": "hidden",
  "table.status.applied": "applied",
  "table.status.screening": "screening",
  "table.status.interview": "interview",
  "table.status.offer": "offer",
  "table.status.rejected": "rejected",
  "table.sortLabel": "Sort:",
  "table.sortDate": "date",
  "table.sortRelevance": "by relevance",
  "table.colDate": "Date",
  "table.colCompany": "Company",
  "table.colTitle": "Job",
  "table.colLocations": "Locations",
  "table.colSalary": "$",
  "jobs.col.reviews": "Reviews",
  "jobs.reviews.gd": "Reviews on Glassdoor",
  "jobs.reviews.levels": "Salaries on Levels.fyi",
  "jobs.reviews.google": "Search reviews on Google",
  "jobs.reviews.gdShort": "GD",
  "jobs.reviews.levelsShort": "L.fyi",
  "table.selectAll": "Select all on this page",
  "table.selectRow": "Select “{title}” for AI scoring",
  "table.colStatus": "Status",
  "table.colActions": "Actions",
  "table.open": "Open",
  "table.noteLabel": "Note",
  "table.remindLabel": "Remind",
  "table.save": "Save",
  "table.cancel": "Cancel",
  "table.today": "today",
  "table.yesterday": "yesterday",
  "table.daysAgo": "{n} d.",
  "table.noteTitle": "Note / reminder",
  "table.followupPastTitle": "Reminder time has come",
  "table.remoteTag": "remote",
  "table.newTag": "new",
  "table.viewTitle": "View job",
  "table.showMore": "Show 100 more ({n} hidden)",

  // ---- JobViewModal ----
  "jobView.aiVerdict": "AI verdict",
  "jobView.descriptionStripped":
    "The description is only available for freshly loaded jobs — cached entries don't keep the full text. Click \"Load\" on the «Jobs» tab to refresh.",
  "jobView.coverLetter.title": "Cover letter",
  "jobView.coverLetter.button": "Cover letter",
  "jobView.coverLetter.loading": "Generating…",
  "jobView.coverLetter.copy": "Copy",
  "jobView.coverLetter.copied": "Copied",
  "jobView.coverLetter.error": "Failed to generate the letter",

  // ---- BoardTab ----
  "board.col.star": "Wishlist",
  "board.col.applied": "Applied",
  "board.col.screening": "Screening",
  "board.col.interview": "Interview",
  "board.col.offer": "Offer",
  "board.col.rejected": "Rejected",
  "board.empty":
    "Job cards will show up here — star a job on the «Jobs» tab to add it to the board.",
  "board.emptyColumn": "—",
  "board.addJob": "Add job",
  "board.stats.total": "Tracked: {n}",
  "board.stats.appliedWeek": "Applied this week: {n}",
  "board.stats.conversion":
    "Conversion: screening {screening} · interview {interview} · offer {offer}",
  "board.tile.total": "Tracked",
  "board.tile.appliedWeek": "Applied this week",
  "board.tile.screening": "To screening",
  "board.tile.interview": "To interview",
  "board.tile.offer": "To offer",

  // ---- JobModal ----
  "job.company": "Company",
  "job.title": "Job title",
  "job.description": "Job description",
  "job.column": "Column / status",
  "job.note": "Note",
  "job.followup": "Follow up",
  "job.save": "Save",
  "job.delete": "Delete",
  "job.deleteConfirm": "Confirm delete?",
  "job.open": "Open posting",
  "job.createTitle": "New job",
  "job.editTitle": "Edit job",
  "job.required": "Company and job title are required",
  "job.discard": "Discard",

  // ---- SettingsModal ----
  "settings.title": "Settings",
  "settings.close": "Close",
  "settings.section.theme": "Theme",
  "settings.section.telegram": "Telegram bot",
  "settings.section.profile": "Candidate profile",
  "settings.section.help": "Help",
  "settings.theme.mode": "Mode",
  "settings.theme.auto": "Auto",
  "settings.theme.light": "Light",
  "settings.theme.dark": "Dark",
  "settings.theme.accent": "Accent color",
  "settings.theme.customColor": "Custom color",
  "settings.telegram.statusEnv": "Via env",
  "settings.telegram.statusKvConfig": "Via settings",
  "settings.telegram.statusKv": "KV",
  "settings.telegram.statusAi": "AI",
  "settings.telegram.chatIdMasked": "chat_id",
  "settings.telegram.tokenLabel": "Bot token",
  "settings.telegram.tokenPlaceholder": "Paste the token from @BotFather",
  "settings.telegram.chatIdLabel": "Chat ID",
  "settings.telegram.chatIdPlaceholder": "e.g. 123456789",
  "settings.telegram.save": "Save",
  "settings.telegram.saving": "Saving…",
  "settings.telegram.needKv": "KV required (Vercel → Storage → Upstash Redis)",
  "settings.telegram.noKvDeploy":
    "KV isn't connected on this deployment — bot settings are unavailable.",
  "settings.telegram.saveSuccess": "Saved",
  "settings.telegram.test": "Test",
  "settings.telegram.testing": "Sending…",
  "settings.telegram.testTitle": "Send a test message to the configured bot",
  "settings.telegram.testSent": "Test message sent — check Telegram",
  "settings.telegram.saveSuccessWebhook": "Saved. Webhook registered automatically — Telegram buttons will work.",
  "settings.telegram.saveSuccessWebhookFailed": "Saved, but webhook registration failed — Telegram buttons may not work.",
  "settings.telegram.saveErrorGeneric": "Save error",
  "settings.telegram.howToTitle": "How to create a bot",
  "settings.telegram.howTo.step1":
    "Message @BotFather on Telegram → /newbot command → copy the token and paste it here.",
  "settings.telegram.howTo.step2":
    "Find your chat_id via @userinfobot — send it any message and it replies with your ID.",
  "settings.telegram.howTo.step3":
    "The button webhook is registered automatically when you save the token. If the buttons don't work, register it manually (command below — fill in your token and the deployment secret):",
  "settings.telegram.howTo.note":
    "The digest is sent 3 times a day and shows only new jobs.",
  "settings.profile.statusLabel": "Profile",
  "settings.profile.placeholder":
    "E.g.: Senior Frontend Engineer, 7+ years, React/TypeScript/Next.js/Node.js. Remote only, based in Ukraine (open to Ukraine, Poland, Europe, EMEA), senior level. Not interested in: junior/internship roles, on-site outside Ukraine, pure backend, QA, management roles without hands-on coding.",
  "settings.profile.hint":
    "Used for AI job scoring (AI score).",
  "settings.help.tipUsdt": "Tip jar (USDT TRC-20):",
  "settings.help.tipCopy": "Copy address",
  "settings.help.tipJar": "Buy me a coffee",
  "settings.unknown": "—",
  "settings.digest.keywordsLabel": "Digest keywords",
  "settings.digest.regionsLabel": "Digest regions",
  "settings.digest.hint": "empty = global defaults",
  "settings.digest.companiesLabel": "My digest companies",
  "settings.digest.companiesPlaceholder":
    "platform:slug, one per line or comma-separated, up to 30. Empty = the global default company list.",
  "settings.digest.companiesHint":
    "empty = the global company list; same format as the Jobs tab (platform:slug)",
  "settings.telegram.digestLabel": "Digest",
  "settings.telegram.digestActive": "active",
  "settings.telegram.digestPausedLabel": "paused",
  "settings.telegram.pause": "Pause digest",
  "settings.telegram.resume": "Resume digest",
  "settings.telegram.pauseToggling": "Updating…",
  "settings.telegram.deleteBot": "Delete bot",
  "settings.telegram.deleteBotConfirm": "Confirm bot deletion?",
  "settings.telegram.deleteBotSuccess": "Bot deleted, webhook revoked",
  "settings.help.export": "Export data",
  "settings.help.import": "Import",
  "settings.help.importSuccess": "imported {n} records",
  "settings.help.importError": "Import error — check the file format",

  // ---- Company catalog packs ----
  "catalog.pack.uaProduct": "🇺🇦 Ukrainian product",
  "catalog.pack.uaFriendly": "UA-friendly (remote)",
  "catalog.pack.uaServices": "🇺🇦 UA IT services",
  "catalog.pack.euRemote": "Remote-friendly (EU)",
  "catalog.pack.aiCompanies": "AI companies",
  "catalog.pack.greatStartups": "Great startups",

  // ---- ResourcesTab ----
  "resources.filterAll": "All",
  "resources.favourites": "Favourites",
  "resources.favouriteAdd": "Add to favourites",
  "resources.favouriteRemove": "Remove from favourites",
  "resources.free": "free",
  "resources.cat.aggregators": "Aggregators & search engines",
  "resources.cat.remote": "Remote boards",
  "resources.cat.ukraine": "Ukrainian market",
  "resources.cat.startups": "Startups",
  "resources.cat.salary": "Salary & company intel",
  "resources.tag.aggregator": "aggregator",
  "resources.tag.europe": "Europe",
  "resources.tag.in-app": "in-app",
  "resources.tag.remote": "remote",
  "resources.tag.salary-data": "salary data",
  "resources.tag.startups": "startups",
  "resources.tag.ukraine": "Ukraine",
  "resources.desc.hiring-cafe":
    "Indexes jobs straight from thousands of ATS boards (Ashby, Greenhouse, Lever, etc.) — the closest analog to this app's Jobs tab, with broader coverage and richer filters.",
  "resources.desc.jobanni":
    "An aggregator that indexes jobs directly from companies' hiring systems (no middlemen, no paid placements), refreshed hourly — search by title, location, and remote/hybrid.",
  "resources.desc.simplify":
    "Aggregated job search plus a browser extension that autofills applications and a status tracker — great for high-volume applying, though autofill occasionally mangles complex forms.",
  "resources.desc.linkedin":
    "The baseline tool — worth setting up keyword alerts here; some listings are duplicated from other sources and match quality depends heavily on your profile.",
  "resources.desc.indeed":
    "The largest volume of any aggregator, but also the most noise — stale, duplicated, or already-closed postings show up often.",
  "resources.desc.otta":
    "Curated tech job matching with shortened applications and a startup focus — smaller volume but higher relevance than Indeed.",
  "resources.desc.wttj":
    "A European (originally French-centric, now broader) job board with a strong company-culture angle — especially strong in France, Benelux, and parts of the rest of Europe.",
  "resources.desc.remotive":
    "A remote-jobs board already wired into this app's Jobs tab — worth visiting directly only for manual browsing beyond the filters.",
  "resources.desc.remoteok":
    "Another remote board auto-pulled into the Jobs tab — the site sells paid \"featured\" slots, which can push less relevant postings to the top.",
  "resources.desc.weworkremotely":
    "One of the oldest remote boards with a large audience — listings are paid for by employers, which filters out some of the lowest-effort postings.",
  "resources.desc.himalayas":
    "A remote board with detailed company profiles (remote policy, time zones) — smaller volume but more transparent terms.",
  "resources.desc.workingnomads":
    "A niche remote board — roughly an order of magnitude smaller than the big aggregators, but also far less noise.",
  "resources.desc.remoterocketship":
    "A remote-jobs aggregator with strong filters (role, stack, timezone, visa/location). Some filters and daily alerts are behind a paid plan; the base is free.",
  "resources.desc.workable-search":
    "Search across every job posted on Workable, with filters for post date and employment type — the link above is already set to \"last day, remote\".",
  "resources.desc.dou":
    "The main board for the Ukrainian IT market, already wired in via RSS on the Jobs tab — the site also hosts a forum and articles.",
  "resources.desc.djinni":
    "Anonymous profile — recruiters reach out to you instead of the other way around; a must for Ukrainian developers who want a more passive search.",
  "resources.desc.nofluffjobs":
    "Every listing requires a salary range — good for fast screening; focused on Poland and Central Europe.",
  "resources.desc.workatastartup":
    "Y Combinator's official job board — apply directly to founders of YC-backed startups, no recruiter middlemen; only companies that went through YC are listed.",
  "resources.desc.wellfound":
    "Formerly AngelList Talent — a large startup directory with public salary/equity ranges, though a fair number of listings are stale.",
  "resources.desc.levelsfyi":
    "Crowdsourced compensation data by level at large tech companies — useful leverage in offer negotiations, though smaller companies are barely covered.",
  "resources.desc.glassdoor":
    "Employee reviews and salary data at scale — huge volume, but reliability is uneven, with both inflated and stale reviews turning up.",
  "resources.desc.dou-salary":
    "DOU's recurring community salary survey by role and level in Ukrainian IT — a solid reference point for the local market specifically.",

  // ---- Threads search ----
  "threads.placeholder": "Keywords, e.g. \"hiring react developer\"",
  "threads.note": "Threads shows search results only when you're signed in, so the search opens in your browser instead of running here. Google finds older posts and filters by date.",
  "threads.presets": "Ideas:",
  "threads.openThreads": "Search in Threads",
  "threads.openRecent": "Threads: most recent",
  "threads.googleDay": "Google: past 24 hours",
  "threads.googleWeek": "Google: past week",
  "threads.googleMonth": "Google: past month",
};

export default en;
