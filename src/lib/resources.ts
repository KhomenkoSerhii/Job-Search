// Curated directory of job-search sites shown on the «🌐 Resources» tab.
// Pure static data — descriptions live in the i18n dicts (resources.desc.<id>),
// category labels in resources.cat.<id>, tag labels in resources.tag.<tag>.

export interface JobResource {
  id: string; // brand name, untranslated
  name: string;
  url: string;
  descKey: string; // i18n key for the 1–2 sentence description
  tags: string[]; // from a fixed set — see resources.tag.* keys in i18n dicts
  free: boolean;
}

export interface ResourceCategory {
  id: string;
  labelKey: string;
  resources: JobResource[];
}

export const RESOURCE_CATEGORIES: ResourceCategory[] = [
  {
    id: "aggregators",
    labelKey: "resources.cat.aggregators",
    resources: [
      {
        id: "hiring-cafe",
        name: "hiring.cafe",
        url: "https://hiring.cafe",
        descKey: "resources.desc.hiring-cafe",
        tags: ["aggregator", "remote"],
        free: true,
      },
      {
        id: "jobanni",
        name: "Jobanni",
        url: "https://jobanni.com",
        descKey: "resources.desc.jobanni",
        tags: ["aggregator"],
        free: true,
      },
      {
        id: "simplify",
        name: "Simplify",
        url: "https://simplify.jobs",
        descKey: "resources.desc.simplify",
        tags: ["aggregator"],
        free: true,
      },
      {
        id: "linkedin",
        name: "LinkedIn Jobs",
        url: "https://www.linkedin.com/jobs",
        descKey: "resources.desc.linkedin",
        tags: ["aggregator"],
        free: true,
      },
      {
        id: "indeed",
        name: "Indeed",
        url: "https://www.indeed.com",
        descKey: "resources.desc.indeed",
        tags: ["aggregator"],
        free: true,
      },
      {
        id: "otta",
        name: "Otta",
        url: "https://otta.com",
        descKey: "resources.desc.otta",
        tags: ["aggregator", "startups"],
        free: true,
      },
      {
        id: "wttj",
        name: "Welcome to the Jungle",
        url: "https://www.welcometothejungle.com",
        descKey: "resources.desc.wttj",
        tags: ["aggregator", "europe"],
        free: true,
      },
      {
        id: "workable-search",
        name: "Workable Job Board",
        url: "https://jobs.workable.com/search?day_range=1&workplace=remote",
        descKey: "resources.desc.workable-search",
        tags: ["aggregator", "remote"],
        free: true,
      },
    ],
  },
  {
    id: "remote",
    labelKey: "resources.cat.remote",
    resources: [
      {
        id: "remotive",
        name: "Remotive",
        url: "https://remotive.com",
        descKey: "resources.desc.remotive",
        tags: ["remote", "in-app"],
        free: true,
      },
      {
        id: "remoteok",
        name: "RemoteOK",
        url: "https://remoteok.com",
        descKey: "resources.desc.remoteok",
        tags: ["remote", "in-app"],
        free: true,
      },
      {
        id: "weworkremotely",
        name: "We Work Remotely",
        url: "https://weworkremotely.com",
        descKey: "resources.desc.weworkremotely",
        tags: ["remote"],
        free: true,
      },
      {
        id: "himalayas",
        name: "Himalayas",
        url: "https://himalayas.app",
        descKey: "resources.desc.himalayas",
        tags: ["remote"],
        free: true,
      },
      {
        id: "workingnomads",
        name: "Working Nomads",
        url: "https://www.workingnomads.com",
        descKey: "resources.desc.workingnomads",
        tags: ["remote"],
        free: true,
      },
      {
        id: "remoterocketship",
        name: "Remote Rocketship",
        url: "https://www.remoterocketship.com",
        descKey: "resources.desc.remoterocketship",
        tags: ["remote", "aggregator"],
        free: true,
      },
    ],
  },
  {
    id: "ukraine",
    labelKey: "resources.cat.ukraine",
    resources: [
      {
        id: "dou",
        name: "DOU",
        url: "https://jobs.dou.ua",
        descKey: "resources.desc.dou",
        tags: ["ukraine", "in-app"],
        free: true,
      },
      {
        id: "djinni",
        name: "Djinni",
        url: "https://djinni.co",
        descKey: "resources.desc.djinni",
        tags: ["ukraine"],
        free: true,
      },
      {
        id: "nofluffjobs",
        name: "NoFluffJobs",
        url: "https://nofluffjobs.com",
        descKey: "resources.desc.nofluffjobs",
        tags: ["ukraine", "europe", "salary-data"],
        free: true,
      },
    ],
  },
  {
    id: "startups",
    labelKey: "resources.cat.startups",
    resources: [
      {
        id: "workatastartup",
        name: "Work at a Startup",
        url: "https://www.workatastartup.com",
        descKey: "resources.desc.workatastartup",
        tags: ["startups"],
        free: true,
      },
      {
        id: "wellfound",
        name: "Wellfound",
        url: "https://wellfound.com",
        descKey: "resources.desc.wellfound",
        tags: ["startups"],
        free: true,
      },
    ],
  },
  {
    id: "salary",
    labelKey: "resources.cat.salary",
    resources: [
      {
        id: "levelsfyi",
        name: "levels.fyi",
        url: "https://www.levels.fyi",
        descKey: "resources.desc.levelsfyi",
        tags: ["salary-data"],
        free: true,
      },
      {
        id: "glassdoor",
        name: "Glassdoor",
        url: "https://www.glassdoor.com",
        descKey: "resources.desc.glassdoor",
        tags: ["salary-data"],
        free: true,
      },
      {
        id: "dou-salary",
        name: "DOU Salary Survey",
        url: "https://jobs.dou.ua/salaries",
        descKey: "resources.desc.dou-salary",
        tags: ["salary-data", "ukraine"],
        free: true,
      },
    ],
  },
];
