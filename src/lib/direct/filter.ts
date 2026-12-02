/** Ids of startup sources, shown separately in the Monitor. */
export const startupIds = (sources: {id: string; group?: string}[]) => new Set(sources.filter(s => s.group === "startups").map(s => s.id));
