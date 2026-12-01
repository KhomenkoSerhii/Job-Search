-- DOU category feeds as Direct sources (main lane). Ids are idFor(canonical(url)) from src/lib/direct/ids.ts.
-- Each feed lists the 25 newest vacancies of a category across all companies and is checked every interval;
-- per-company DOU feeds stay, they are the ones that close vacancies.
insert into direct_sources (id, name, url, enabled, status, known) values
  ('b99aa66aa0ce2a7d310b3ae5', 'DOU · Front End',  'https://jobs.dou.ua/vacancies/feeds/?category=Front%20End', true, 'pending', '{}'),
  ('a4bc2c5bb1eac2922f2611ec', 'DOU · Fullstack',  'https://jobs.dou.ua/vacancies/feeds/?category=Fullstack',   true, 'pending', '{}'),
  ('98824817423e5eea73bc56e2', 'DOU · JavaScript', 'https://jobs.dou.ua/vacancies/feeds/?category=JavaScript',  true, 'pending', '{}'),
  ('f6cc601f06f219f244d5a1ef', 'DOU · Node.js',    'https://jobs.dou.ua/vacancies/feeds/?category=Node.js',     true, 'pending', '{}')
on conflict (id) do nothing;
