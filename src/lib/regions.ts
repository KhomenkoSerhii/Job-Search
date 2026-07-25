// Location-term expansion: "europe" also matches country/city names,
// a country also matches its major cities — fewer false exclusions.
// 1:1 port from job-search-tool.html
export const REGION_SYNONYMS: Record<string, string[]> = {
  ukraine: ["kyiv", "kiev", "lviv", "kharkiv", "odesa", "dnipro"],
  poland: ["warsaw", "krakow", "kraków", "wroclaw", "wrocław", "gdansk", "gdańsk", "poznan", "poznań"],
  europe: [
    "eu", "emea", "cet", "ukraine", "poland", "germany", "spain", "portugal",
    "netherlands", "france", "italy", "czech", "romania", "bulgaria",
    "hungary", "austria", "belgium", "denmark", "sweden", "norway",
    "finland", "estonia", "latvia", "lithuania", "ireland", "greece",
    "croatia", "slovakia", "slovenia", "serbia", "switzerland",
    "united kingdom", "uk", "london", "berlin", "amsterdam", "paris",
    "madrid", "barcelona", "lisbon", "dublin", "prague", "vienna",
    "warsaw", "kyiv", "kiev", "zurich", "munich", "stockholm",
    "copenhagen", "helsinki", "tallinn", "vilnius", "riga", "bucharest",
    "sofia", "budapest", "athens", "zagreb", "bratislava", "ljubljana",
    "belgrade", "brussels", "oslo", "hamburg", "cologne", "milan", "rome",
  ],
  emea: ["europe", "middle east", "africa"],
  remote: ["anywhere", "worldwide", "global", "distributed", "work from home", "wfh"],
};

export function expandRegionTerm(term: string): string[] {
  const extra = REGION_SYNONYMS[term] || [];
  // one level of nesting: europe → ukraine → kyiv
  const nested = extra.flatMap((t) => REGION_SYNONYMS[t] || []);
  return [term, ...extra, ...nested];
}
