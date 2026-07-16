import { NextResponse } from "next/server";
import type { AtsSource, BoardSource, FetchError, Job, JobsResponse } from "@/lib/types";
import { ATS, BOARDS } from "@/lib/fetchers";
import { dedupeJobs } from "@/lib/filter";

export const maxDuration = 60;

interface JobsRequestBody {
  companies?: unknown;
  boards?: unknown;
}

interface ParsedCompany {
  platform: AtsSource;
  slug: string;
}

const ATS_KEYS = Object.keys(ATS) as AtsSource[];
const BOARD_KEYS = Object.keys(BOARDS) as BoardSource[];

function parseCompanies(raw: unknown): ParsedCompany[] {
  if (!Array.isArray(raw)) return [];
  const out: ParsedCompany[] = [];
  for (const entry of raw) {
    if (typeof entry !== "string") continue;
    const line = entry.trim();
    if (!line || line.startsWith("#")) continue;
    const i = line.indexOf(":");
    if (i === -1) continue;
    const platform = line.slice(0, i).trim();
    const slug = line.slice(i + 1).trim();
    if (!slug) continue;
    if (!(ATS_KEYS as string[]).includes(platform)) continue;
    out.push({ platform: platform as AtsSource, slug });
  }
  return out;
}

function parseBoards(raw: unknown): BoardSource[] {
  if (!Array.isArray(raw)) return [];
  const out: BoardSource[] = [];
  for (const entry of raw) {
    if (typeof entry !== "string") continue;
    const name = entry.trim();
    if ((BOARD_KEYS as string[]).includes(name) && !out.includes(name as BoardSource)) {
      out.push(name as BoardSource);
    }
  }
  return out;
}

export async function POST(request: Request): Promise<Response> {
  let body: JobsRequestBody;
  try {
    body = (await request.json()) as JobsRequestBody;
  } catch {
    body = {};
  }

  const companies = parseCompanies(body.companies);
  const boards = parseBoards(body.boards);

  const errors: FetchError[] = [];
  const jobLists: Job[][] = [];

  const companyResults = await Promise.allSettled(
    companies.map((c) => ATS[c.platform](c.slug)),
  );
  companyResults.forEach((res, i) => {
    const c = companies[i];
    if (res.status === "fulfilled") jobLists.push(res.value);
    else
      errors.push({
        source: `${c.platform}:${c.slug}`,
        message: res.reason instanceof Error ? res.reason.message : String(res.reason),
      });
  });

  const boardResults = await Promise.allSettled(boards.map((b) => BOARDS[b]()));
  boardResults.forEach((res, i) => {
    const b = boards[i];
    if (res.status === "fulfilled") jobLists.push(res.value);
    else
      errors.push({
        source: b,
        message: res.reason instanceof Error ? res.reason.message : String(res.reason),
      });
  });

  const jobs = dedupeJobs(jobLists.flat());
  const responseBody: JobsResponse = { jobs, errors };
  return NextResponse.json(responseBody);
}
