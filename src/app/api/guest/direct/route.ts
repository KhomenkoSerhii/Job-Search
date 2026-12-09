import { NextResponse } from "next/server";
import * as db from "@/lib/direct/db";
import { guestOrOwner, guestSnapshot } from "@/lib/direct/guest-read";
import { demoJob, demoSnapshot } from "@/lib/demo/data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// A guest's GET /api/direct (src/proxy.ts rewrites it here): the real vacancies and sources, read
// only, without the personal data. Without a database (local runs, E2E) the made-up demo data.
const HEADERS = { "Cache-Control": "no-store", "X-Guest": "1" };
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: HEADERS });

export async function GET(request: Request): Promise<NextResponse> {
  if (!guestOrOwner(request)) return json({ error: "Гостьовий час минув" }, 401);
  const params = new URL(request.url).searchParams;
  const action = params.get("action");
  if (action && action !== "version" && action !== "job") return json({ error: "Недоступно в гостьовому режимі" }, 403);
  try {
    if (action === "version") {
      const { revision, workerHeartbeat, lastScan } = await db.version();
      return json({ revision, workerHeartbeat, lastScan });
    }
    if (action === "job") {
      const id = params.get("id") ?? "";
      const job = id ? await db.getJob(id) : await db.getJobByUrl(params.get("url") ?? "");
      return job ? json(job) : json({ error: "Вакансію не знайдено" }, 404);
    }
    return json(guestSnapshot(await db.snapshot()));
  } catch (e) {
    if (!(e instanceof db.DirectDbMissing)) return json({ error: e instanceof Error ? e.message : String(e) }, 400);
    if (action === "version") {
      const { revision, workerHeartbeat, lastScan } = demoSnapshot();
      return json({ revision, workerHeartbeat, lastScan });
    }
    if (action === "job") {
      const job = demoJob(params.get("id") ?? params.get("url") ?? "");
      return job ? json(job) : json({ error: "Вакансію не знайдено" }, 404);
    }
    return json(demoSnapshot());
  }
}
