// Офлайн-збагачення: беремо великий список UA IT/аутсорс/продуктових компаній,
// пробуємо кожну по всіх ATS зі slug-варіантами, лишаємо ті, що віддають jobs>0.
// Вихід — верифіковані platform:slug для пака.

const names = [
  "softserve","epam","globallogic","luxoft","ciklum","eleks","nix","n-ix","intellias",
  "dataart","sigma","sigmasoftware","miratech","infopulse","levi9","symphony","symphonysolutions",
  "devico","devpro","dev-pro","beetroot","mobidev","techmagic","uptech","railsware","djangostars",
  "django-stars","brainhub","sombra","ardas","binariks","softjourn","softermii","fively","leobit",
  "dataforest","yalantis","perfectial","jappware","andersen","wesoftyou","incora","innovecs",
  "intellisoft","lohika","griddynamics","verygoodsecurity","vgs","kevel","respeecher","preply",
  "grammarly","macpaw","genesis","solidgate","ajax","restream","people-ai","peopleai","laba",
  "pandadoc","airslate","gitlab","jooble","competera","petcube","boosta","netpeak","promodo",
  "uklon","youscan","reface","holywater","universe","obrio","headway","betterme","promova",
  "mateacademy","mate","fuelfinance","spendbase","allset","weblium","dashdevs","wix","deel",
  "remote","turing","toptal","andela","sift","binance","3shape","samsung","snap","raiffeisen",
  "wise","revolut","bolt","attentive","ramp","notion","clickup","spotify","palantir","readdle",
  "keiki","howly","kraken","wirex","fintechfarm","betterme-team","sportbank","monobank","rozetka",
  "megogo","allstars","allstars-it","softelegance","codemotion","deployed","zoola","romexsoft",
  "abto","abtosoftware","qubit","qubitlabs","spd","spdload","greenm","greenice","exadel",
  "customertimes","daxx","sciforce","kindgeek","geniusee","echo","3shapeukraine","mwdn",
];

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const endpoints = {
  ashby: (s) => `https://api.ashbyhq.com/posting-api/job-board/${s}?includeCompensation=true`,
  lever: (s) => `https://api.lever.co/v0/postings/${s}?mode=json`,
  greenhouse: (s) => `https://boards-api.greenhouse.io/v1/boards/${s}/jobs?content=true`,
  workable: (s) => `https://apply.workable.com/api/v1/widget/accounts/${s}?details=false`,
  smartrecruiters: (s) => `https://api.smartrecruiters.com/v1/companies/${s}/postings?limit=100`,
};
function count(pf, d) {
  if (pf === "lever") return Array.isArray(d) ? d.length : 0;
  if (pf === "smartrecruiters") return typeof d.totalFound === "number" ? d.totalFound : (d.content?.length ?? 0);
  return Array.isArray(d.jobs) ? d.jobs.length : 0;
}
async function probe(pf, slug) {
  try {
    const r = await fetch(endpoints[pf](slug), { signal: AbortSignal.timeout(12000), headers: { "User-Agent": "Mozilla/5.0" } });
    if (!r.ok) return null;
    const n = count(pf, await r.json());
    return n > 0 ? { pf, slug, n } : null;
  } catch { return null; }
}

const tasks = [];
for (const name of names) {
  for (const pf of ["ashby", "lever", "greenhouse", "workable"]) tasks.push(probe(pf, name));
  tasks.push(probe("smartrecruiters", cap(name)));
}

const res = (await Promise.all(tasks)).filter(Boolean);
// дедуп по slug: беремо платформу з найбільшою к-стю
const best = {};
for (const r of res) {
  const key = r.slug.toLowerCase();
  if (!best[key] || r.n > best[key].n) best[key] = r;
}
const hits = Object.values(best).sort((a, b) => b.n - a.n);
console.log("=== VERIFIED HITS ===");
for (const h of hits) console.log(`${h.pf}:${h.slug}  →  ${h.n}`);
console.log(`\n${hits.length} companies with live ATS API, of ${names.length} probed`);
