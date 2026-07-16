import { NextResponse } from "next/server";
import type { StatusMap } from "@/lib/types";
import { kvEnabled, kvGetJSON, kvSetJSON } from "@/lib/kv";
import { getUid, userKey, registerUid } from "@/lib/user";

const MAX_SEEN = 30000;

export async function GET(request: Request): Promise<Response> {
  if (!kvEnabled()) return NextResponse.json({ enabled: false });

  const uid = getUid(request);
  const statusesKey = userKey(uid, "statuses");
  const seenKey = userKey(uid, "seen");

  const [statuses, seen] = await Promise.all([
    kvGetJSON<StatusMap>(statusesKey),
    kvGetJSON<string[]>(seenKey),
  ]);

  return NextResponse.json({
    enabled: true,
    statuses: statuses ?? {},
    seen: seen ?? [],
  });
}

interface PutBody {
  statuses?: StatusMap;
  seen?: string[];
}

export async function PUT(request: Request): Promise<Response> {
  if (!kvEnabled()) return NextResponse.json({ enabled: false });

  const uid = getUid(request);
  const statusesKey = userKey(uid, "statuses");
  const seenKey = userKey(uid, "seen");

  const body = (await request.json().catch(() => ({}))) as PutBody;
  const incomingStatuses = body.statuses ?? {};
  const incomingSeen = body.seen ?? [];

  const [storedStatuses, storedSeen] = await Promise.all([
    kvGetJSON<StatusMap>(statusesKey),
    kvGetJSON<string[]>(seenKey),
  ]);

  const mergedStatuses: StatusMap = { ...(storedStatuses ?? {}) };
  for (const [url, entry] of Object.entries(incomingStatuses)) {
    const existing = mergedStatuses[url];
    if (!existing || entry.ts >= existing.ts) {
      mergedStatuses[url] = entry;
    }
  }

  const mergedSeenSet = new Set([...(storedSeen ?? []), ...incomingSeen]);
  const mergedSeen = [...mergedSeenSet].slice(-MAX_SEEN);

  await Promise.all([
    kvSetJSON(statusesKey, mergedStatuses),
    kvSetJSON(seenKey, mergedSeen),
    registerUid(uid),
  ]);

  return NextResponse.json({
    enabled: true,
    statuses: mergedStatuses,
    seen: mergedSeen,
  });
}
