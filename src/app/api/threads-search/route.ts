import { NextResponse } from "next/server";
import { searchThreads } from "@/lib/threadsSearch";
import { checkRateLimit, rateLimitMessage } from "@/lib/ratelimit";

export const maxDuration = 15;

interface ThreadsSearchBody {
  query?: string;
}

export async function POST(request: Request): Promise<Response> {
  const body = (await request.json().catch(() => ({}))) as ThreadsSearchBody;
  const query = typeof body.query === "string" ? body.query.trim() : "";
  if (!query) {
    return NextResponse.json({ error: "Порожній пошуковий запит" }, { status: 400 });
  }

  const rl = await checkRateLimit(request, "threads-search");
  if (!rl.ok) {
    return NextResponse.json({ error: rateLimitMessage() }, { status: 429 });
  }

  try {
    const posts = await searchThreads(query);
    return NextResponse.json({ posts });
  } catch (err) {
    return NextResponse.json({
      posts: [],
      error: (err as Error).message || "Пошук у Threads тимчасово недоступний",
    });
  }
}
