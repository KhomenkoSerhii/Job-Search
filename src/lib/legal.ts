// Terms of Service and Privacy Policy content, in both interface languages.
//
// Kept here as structured data rather than in the flat i18n dictionaries: these
// are long-form documents with headings and lists, and dot-keys would shred them
// into dozens of fragments that are impossible to read or review as a whole.
//
// The privacy text describes what this codebase actually does. If storage keys,
// synced fields, or third-party calls change, this file has to change with them.

import type { Lang } from "@/hooks/useI18n";

export interface LegalBlock {
  heading: string;
  paragraphs?: string[];
  bullets?: string[];
}

export interface LegalDoc {
  title: string;
  updated: string;
  intro: string;
  blocks: LegalBlock[];
}

export type LegalSlug = "terms" | "privacy";

// ISO date, rendered as-is; update when the text changes materially.
const UPDATED = "2026-07-25";

const TERMS_UK: LegalDoc = {
  title: "Умови користування",
  updated: UPDATED,
  intro:
    "Job Search Builder — безкоштовний інструмент для пошуку роботи. Користуючись ним, ти погоджуєшся з умовами нижче.",
  blocks: [
    {
      heading: "Що це за сервіс",
      paragraphs: [
        "Інструмент допомагає складати пошукові запити, витягувати вакансії з відкритих API джоб-бордів і ATS, оцінювати їх відповідність твоєму профілю за допомогою AI та вести власний трекер відгуків.",
        "Сервіс безкоштовний, надається «як є», без гарантій доступності. Реєстрації немає: ти працюєш анонімно.",
      ],
    },
    {
      heading: "Дані про вакансії надходять від третіх сторін",
      paragraphs: [
        "Вакансії беруться з публічних API джоб-бордів і систем ATS. Ми не є їхнім джерелом і не контролюємо їх зміст, актуальність чи достовірність.",
        "Вакансія може бути застарілою, закритою, дубльованою або описаною неточно. Перед відгуком перевіряй першоджерело за посиланням у картці.",
      ],
    },
    {
      heading: "AI-оцінка є орієнтиром, а не порадою",
      paragraphs: [
        "Оцінка відповідності та згенеровані супровідні листи створюються мовною моделлю. Вона може помилятися, вигадувати факти й хибно тлумачити вакансію.",
        "Не покладайся лише на неї при рішеннях про працевлаштування. Усе, що надсилаєш роботодавцю, вичитуй сам.",
      ],
    },
    {
      heading: "Прийнятне використання",
      bullets: [
        "Не обходь і не намагайся обійти ліміти запитів.",
        "Не використовуй сервіс для масового автоматизованого збору даних.",
        "Не перепродавай доступ і не видавай сервіс за власний продукт.",
        "Не намагайся отримати доступ до даних інших користувачів.",
      ],
    },
    {
      heading: "Ліміти",
      paragraphs: [
        "AI-функції обмежені добовим лімітом запитів, спільним для однієї IP-адреси. Ліміт існує тому, що кожен запит коштує грошей автору.",
      ],
    },
    {
      heading: "Права на код і контент",
      paragraphs: [
        "Вихідний код, інтерфейс, дизайн, а також куратовані добірки компаній і ресурсів разом із їхніми описами належать автору. Усі права збережено.",
        "Публікація коду у відкритому репозиторії призначена для читання й оцінювання, а не для повторного використання. Копіювання, розгортання чи комерційне використання без письмового дозволу заборонені. Точні умови — у файлі LICENSE репозиторію.",
      ],
    },
    {
      heading: "Відповідальність",
      paragraphs: [
        "Автор не відповідає за жодні збитки, втрачені можливості чи наслідки рішень, ухвалених на основі даних або AI-оцінок сервісу.",
      ],
    },
    {
      heading: "Зміни та припинення",
      paragraphs: [
        "Умови можуть змінюватися; актуальна редакція завжди на цій сторінці. Сервіс може бути змінений або припинений у будь-який момент без попередження.",
      ],
    },
  ],
};

const TERMS_EN: LegalDoc = {
  title: "Terms of Service",
  updated: UPDATED,
  intro:
    "Job Search Builder is a free job hunting tool. By using it, you agree to the terms below.",
  blocks: [
    {
      heading: "What this service is",
      paragraphs: [
        "The tool helps you build search queries, pull job postings from public job board and ATS APIs, score how well they match your profile using AI, and track your own applications.",
        "It is free and provided as is, with no guarantee of availability. There are no accounts: you use it anonymously.",
      ],
    },
    {
      heading: "Job data comes from third parties",
      paragraphs: [
        "Postings are fetched from public job board and ATS APIs. We are not their source and do not control their content, freshness, or accuracy.",
        "A posting may be stale, already closed, duplicated, or inaccurately described. Check the original listing through the link on the card before applying.",
      ],
    },
    {
      heading: "AI scoring is a hint, not advice",
      paragraphs: [
        "Match scores and generated cover letters are produced by a language model. It can be wrong, invent facts, and misread a posting.",
        "Do not rely on it alone for employment decisions. Read anything you send to an employer yourself.",
      ],
    },
    {
      heading: "Acceptable use",
      bullets: [
        "Do not circumvent, or attempt to circumvent, the request limits.",
        "Do not use the service for bulk automated data collection.",
        "Do not resell access or present the service as your own product.",
        "Do not attempt to reach other people's data.",
      ],
    },
    {
      heading: "Limits",
      paragraphs: [
        "AI features are capped by a daily request limit shared per IP address. The cap exists because every request costs the author money.",
      ],
    },
    {
      heading: "Rights in the code and content",
      paragraphs: [
        "The source code, interface, design, and the curated company and resource directories together with their descriptions belong to the author. All rights reserved.",
        "The code is published for reading and evaluation, not for reuse. Copying, deploying, or commercial use without written permission is not allowed. The exact terms are in the repository's LICENSE file.",
      ],
    },
    {
      heading: "Liability",
      paragraphs: [
        "The author is not liable for any loss, missed opportunity, or consequence of decisions made on the basis of the service's data or AI scores.",
      ],
    },
    {
      heading: "Changes and termination",
      paragraphs: [
        "These terms may change; the current version is always on this page. The service may be changed or discontinued at any time without notice.",
      ],
    },
  ],
};

const PRIVACY_UK: LegalDoc = {
  title: "Політика конфіденційності",
  updated: UPDATED,
  intro:
    "Коротко: акаунтів немає, кукі не використовуються, аналітики й рекламних трекерів немає. Майже все зберігається у твоєму браузері.",
  blocks: [
    {
      heading: "Що зберігається у твоєму браузері",
      paragraphs: [
        "У localStorage, тобто локально на твоєму пристрої й нікуди не надсилається за замовчуванням:",
      ],
      bullets: [
        "профіль кандидата — текст, який ти вводиш у налаштуваннях;",
        "статуси відгуків, нотатки й дати нагадувань;",
        "улюблені ресурси та вже переглянуті вакансії;",
        "AI-оцінки, фільтри пошуку й кеш завантажених вакансій;",
        "мова інтерфейсу, тема, акцентний колір;",
        "анонімний ідентифікатор (випадковий UUID), який відокремлює твої дані від чужих.",
      ],
    },
    {
      heading: "Анонімний ідентифікатор",
      paragraphs: [
        "При першому візиті браузер генерує випадковий UUID. Він не пов'язаний із твоїм іменем, поштою чи будь-якими особистими даними й не використовується для відстеження між сайтами.",
        "Якщо очистити дані браузера, ідентифікатор зникне, а разом із ним — доступ до збережених у хмарі даних.",
      ],
    },
    {
      heading: "Що потрапляє на сервер",
      paragraphs: [
        "Лише якщо на конкретному розгортанні під'єднано сховище. Дані зберігаються під анонімним ідентифікатором:",
      ],
      bullets: [
        "статуси відгуків і список переглянутих вакансій — для синхронізації між пристроями;",
        "улюблені ресурси;",
        "профіль кандидата й налаштування дайджесту — якщо ти їх зберіг;",
        "токен Telegram-бота й chat id — лише якщо ти сам їх ввів.",
      ],
    },
    {
      heading: "Треті сторони",
      bullets: [
        "Groq — при запуску AI-оцінки або генерації листа туди надсилається текст твого профілю разом із назвами, компаніями й описами вибраних вакансій.",
        "Telegram — якщо ти під'єднав бота, сповіщення надсилаються через їхній API.",
        "Джоб-борди й ATS — їх запитує сервер, а не твій браузер, тож твоя IP-адреса їм не передається.",
        "Vercel — хостинг; як і будь-який хостинг, веде технічні журнали запитів.",
      ],
    },
    {
      heading: "Чого немає",
      bullets: [
        "Кукі не встановлюються взагалі.",
        "Немає Google Analytics і будь-якої іншої аналітики.",
        "Немає рекламних чи міжсайтових трекерів.",
        "Дані не продаються й не передаються третім сторонам поза переліком вище.",
      ],
    },
    {
      heading: "Ліміти запитів",
      paragraphs: [
        "Для обмеження AI-запитів використовується IP-адреса — вона потрібна лише як лічильник на добу й не пов'язується з твоїм профілем чи ідентифікатором.",
      ],
    },
    {
      heading: "Контроль над даними",
      bullets: [
        "Експорт: кнопка «Експорт даних» у налаштуваннях віддає все у JSON-файл.",
        "Видалення локальних даних: очищення даних сайту в браузері прибирає все.",
        "Видалення бота: кнопка видалення в налаштуваннях прибирає токен і chat id зі сховища.",
        "Оскільки акаунтів немає, ми не можемо ідентифікувати тебе на запит — керування даними повністю у твоїх руках.",
      ],
    },
    {
      heading: "Зміни",
      paragraphs: [
        "Політика може оновлюватися разом із функціоналом. Актуальна редакція завжди на цій сторінці, дата оновлення — угорі.",
      ],
    },
  ],
};

const PRIVACY_EN: LegalDoc = {
  title: "Privacy Policy",
  updated: UPDATED,
  intro:
    "In short: no accounts, no cookies, no analytics or ad trackers. Almost everything stays in your browser.",
  blocks: [
    {
      heading: "What is stored in your browser",
      paragraphs: [
        "Held in localStorage, on your own device, and not sent anywhere by default:",
      ],
      bullets: [
        "your candidate profile — the text you type in settings;",
        "application statuses, notes, and follow-up dates;",
        "favourited resources and jobs you have already seen;",
        "AI scores, search filters, and the cache of fetched jobs;",
        "interface language, theme, and accent colour;",
        "an anonymous identifier (a random UUID) that separates your data from anyone else's.",
      ],
    },
    {
      heading: "The anonymous identifier",
      paragraphs: [
        "On your first visit the browser generates a random UUID. It is not tied to your name, email, or any personal detail, and it is not used for cross-site tracking.",
        "Clearing your browser data removes it, and with it access to anything stored in the cloud.",
      ],
    },
    {
      heading: "What reaches the server",
      paragraphs: [
        "Only if the deployment you use has storage connected. Data is kept under the anonymous identifier:",
      ],
      bullets: [
        "application statuses and the seen-jobs list, so devices stay in sync;",
        "favourited resources;",
        "your candidate profile and digest settings, if you saved them;",
        "a Telegram bot token and chat id, only if you entered them yourself.",
      ],
    },
    {
      heading: "Third parties",
      bullets: [
        "Groq — when you run AI scoring or generate a cover letter, your profile text is sent along with the titles, companies, and descriptions of the selected jobs.",
        "Telegram — if you connected a bot, notifications go through their API.",
        "Job boards and ATS providers — queried by the server, not by your browser, so your IP address is not shared with them.",
        "Vercel — hosting; like any host, it keeps technical request logs.",
      ],
    },
    {
      heading: "What there is none of",
      bullets: [
        "No cookies are set at all.",
        "No Google Analytics or any other analytics.",
        "No advertising or cross-site trackers.",
        "Data is not sold or shared beyond the list above.",
      ],
    },
    {
      heading: "Rate limiting",
      paragraphs: [
        "AI requests are capped using your IP address. It serves purely as a per-day counter and is not linked to your profile or identifier.",
      ],
    },
    {
      heading: "Control over your data",
      bullets: [
        "Export: the “Export data” button in settings writes everything to a JSON file.",
        "Deleting local data: clearing site data in your browser removes all of it.",
        "Deleting the bot: the delete button in settings removes the token and chat id from storage.",
        "Because there are no accounts, we cannot identify you on request — control of the data is entirely yours.",
      ],
    },
    {
      heading: "Changes",
      paragraphs: [
        "This policy may be updated as the product changes. The current version is always on this page, with the date at the top.",
      ],
    },
  ],
};

export const LEGAL_DOCS: Record<LegalSlug, Record<Lang, LegalDoc>> = {
  terms: { uk: TERMS_UK, en: TERMS_EN },
  privacy: { uk: PRIVACY_UK, en: PRIVACY_EN },
};
