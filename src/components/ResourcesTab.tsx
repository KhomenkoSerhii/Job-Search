"use client";

import { useMemo, useState } from "react";
import { useI18n } from "@/hooks/useI18n";
import { RESOURCE_CATEGORIES, type JobResource } from "@/lib/resources";

// Full set of tags actually present across RESOURCE_CATEGORIES, in a stable
// display order — computed once at module load since the data is static.
const ALL_TAGS: string[] = Array.from(
  new Set(RESOURCE_CATEGORIES.flatMap((cat) => cat.resources.flatMap((r) => r.tags))),
);

function ResourceCard({ resource }: { resource: JobResource }) {
  const { t } = useI18n();

  return (
    <div className="rounded-[14px] border border-(--border) bg-(--card) p-3.5">
      <a
        href={resource.url}
        target="_blank"
        rel="noopener noreferrer"
        className="font-semibold text-(--fg) no-underline hover:underline"
      >
        {resource.name}
      </a>
      <p className="mt-1 mb-2 text-[13px] text-(--muted)">{t(resource.descKey)}</p>
      <div className="flex flex-wrap gap-1.5">
        {resource.free ? (
          <span className="rounded-full bg-(--chip) px-2 py-0.5 text-[11px] font-semibold text-(--fg)">
            {t("resources.free")}
          </span>
        ) : null}
        {resource.tags.map((tag) =>
          tag === "in-app" ? (
            <span
              key={tag}
              className="rounded-full border border-(--accent) bg-(--accent) px-2 py-0.5 text-[11px] font-semibold text-(--accent-fg)"
            >
              {t(`resources.tag.${tag}`)}
            </span>
          ) : (
            <span
              key={tag}
              className="rounded-full bg-(--chip) px-2 py-0.5 text-[11px] text-(--muted)"
            >
              {t(`resources.tag.${tag}`)}
            </span>
          ),
        )}
      </div>
    </div>
  );
}

export function ResourcesTab() {
  const { t } = useI18n();
  const [activeTags, setActiveTags] = useState<string[]>([]);

  const toggleTag = (tag: string) => {
    setActiveTags((prev) =>
      prev.includes(tag) ? prev.filter((tg) => tg !== tag) : [...prev, tag],
    );
  };

  const filteredCategories = useMemo(() => {
    if (activeTags.length === 0) return RESOURCE_CATEGORIES;
    return RESOURCE_CATEGORIES.map((cat) => ({
      ...cat,
      resources: cat.resources.filter((r) => r.tags.some((tag) => activeTags.includes(tag))),
    })).filter((cat) => cat.resources.length > 0);
  }, [activeTags]);

  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => setActiveTags([])}
          className={
            "cursor-pointer rounded-full border px-2.5 py-1 text-[12px] font-semibold " +
            (activeTags.length === 0
              ? "border-(--accent) bg-(--accent) text-(--accent-fg)"
              : "border-(--border) bg-(--card) text-(--fg)")
          }
        >
          {t("resources.filterAll")}
        </button>
        {ALL_TAGS.map((tag) => (
          <button
            key={tag}
            type="button"
            onClick={() => toggleTag(tag)}
            className={
              "cursor-pointer rounded-full border px-2.5 py-1 text-[12px] font-semibold " +
              (activeTags.includes(tag)
                ? "border-(--accent) bg-(--accent) text-(--accent-fg)"
                : "border-(--border) bg-(--card) text-(--fg)")
            }
          >
            {t(`resources.tag.${tag}`)}
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-5">
        {filteredCategories.map((cat) => (
          <section key={cat.id}>
            <h3 className="mb-2 text-[13px] font-semibold tracking-wide text-(--muted) uppercase">
              {t(cat.labelKey)}
            </h3>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {cat.resources.map((resource) => (
                <ResourceCard key={resource.id} resource={resource} />
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
