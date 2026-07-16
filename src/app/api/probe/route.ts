import { NextResponse } from "next/server";
import type { AtsSource } from "@/lib/types";
import { ATS } from "@/lib/fetchers";

const PROBE_PLATFORMS: AtsSource[] = [
  "ashby",
  "lever",
  "greenhouse",
  "workable",
  "smartrecruiters",
];

interface ProbeResult {
  platform: string;
  slug: string;
  count: number;
}

export async function GET(request: Request): Promise<Response> {
  const { searchParams } = new URL(request.url);
  const name = searchParams.get("name") || "";
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "");

  if (!slug) {
    return NextResponse.json({ found: [] satisfies ProbeResult[] });
  }

  const results = await Promise.allSettled(
    PROBE_PLATFORMS.map((platform) => ATS[platform](slug)),
  );

  const found: ProbeResult[] = [];
  results.forEach((res, i) => {
    if (res.status === "fulfilled" && res.value.length > 0) {
      found.push({ platform: PROBE_PLATFORMS[i], slug, count: res.value.length });
    }
  });

  return NextResponse.json({ found });
}
