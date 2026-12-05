import { NextResponse } from "next/server";
import { demoJob, demoSnapshot } from "@/lib/demo/data";

export const dynamic = "force-dynamic";

// The guest's /api/direct reads (src/proxy.ts rewrites them here): demo data only.
const HEADERS = { "Cache-Control": "no-store", "X-Demo": "1" };

export function GET(request: Request): NextResponse {
  const params = new URL(request.url).searchParams;
  const action = params.get("action");
  if (action === "version") {
    const { revision, workerHeartbeat, lastScan } = demoSnapshot();
    return NextResponse.json({ revision, workerHeartbeat, lastScan }, { headers: HEADERS });
  }
  if (action === "job") {
    const job = demoJob(params.get("id") ?? params.get("url") ?? "");
    return job
      ? NextResponse.json(job, { headers: HEADERS })
      : NextResponse.json({ error: "Вакансію не знайдено" }, { status: 404, headers: HEADERS });
  }
  if (action) return NextResponse.json({ error: "Недоступно в демо-режимі" }, { status: 403, headers: HEADERS });
  return NextResponse.json(demoSnapshot(), { headers: HEADERS });
}
