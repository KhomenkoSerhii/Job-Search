"use client";

import { useState } from "react";
import { Search, ExternalLink } from "lucide-react";
import { useI18n } from "@/hooks/useI18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ThreadsPost } from "@/lib/types";

interface ThreadsSearchResponse {
  posts?: ThreadsPost[];
  error?: string;
  failed?: boolean;
}

export function ThreadsSearchTab() {
  const { t, lang } = useI18n();
  const locale = lang === "uk" ? "uk" : "en-GB";
  const [query, setQuery] = useState("");
  const [posts, setPosts] = useState<ThreadsPost[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [searched, setSearched] = useState(false);

  const runSearch = async () => {
    if (loading) return;
    const q = query.trim();
    if (!q) return;
    setLoading(true);
    setError("");
    try {
      const r = await fetch("/api/threads-search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: q }),
      });
      const data = (await r.json().catch(() => ({}))) as ThreadsSearchResponse;
      if (!r.ok) {
        setError(data.error || t("threads.error"));
        setPosts([]);
      } else if (data.failed) {
        setError(t("threads.error"));
        setPosts([]);
      } else {
        setPosts(data.posts || []);
      }
    } catch {
      setError(t("threads.error"));
      setPosts([]);
    } finally {
      setLoading(false);
      setSearched(true);
    }
  };

  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-2">
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") runSearch();
          }}
          placeholder={t("threads.placeholder")}
          className="max-w-[420px]"
        />
        <Button onClick={runSearch} disabled={loading || !query.trim()}>
          <Search size={14} className="inline shrink-0" />
          {loading ? t("threads.loading") : t("threads.search")}
        </Button>
      </div>

      {error ? (
        <div className="mb-3 text-xs text-(--bad, #e05555)">{error}</div>
      ) : null}

      {!loading && !error && searched && posts.length === 0 ? (
        <div className="rounded-[9px] border border-dashed border-(--border) bg-(--bg) px-3 py-2.5 text-[12.5px] text-(--muted)">
          {t("threads.empty")}
        </div>
      ) : null}

      <div className="flex flex-col gap-2.5">
        {posts.map((post) => (
          <div
            key={post.id}
            className="rounded-[14px] border border-(--border) bg-(--card) p-3.5"
          >
            <div className="mb-1 flex items-center justify-between gap-2">
              <span className="text-[13px] font-semibold text-(--accent)">
                {post.authorHandle}
              </span>
              {post.publishedAt ? (
                <span className="text-[11px] text-(--muted)">
                  {new Date(post.publishedAt).toLocaleDateString(locale)}
                </span>
              ) : null}
            </div>
            <p className="mb-2 text-[13px] text-(--fg)">{post.text}</p>
            <a
              href={post.permalink}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[12px] text-(--accent) no-underline hover:underline"
            >
              <ExternalLink size={12} className="inline shrink-0" />
              {t("threads.open")}
            </a>
          </div>
        ))}
      </div>
    </div>
  );
}
