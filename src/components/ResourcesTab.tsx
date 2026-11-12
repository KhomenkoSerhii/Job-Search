"use client";

import { useMemo, useState } from "react";
import { Star } from "lucide-react";
import { useI18n } from "@/hooks/useI18n";
import { useFavourites } from "@/hooks/useFavourites";
import { RESOURCE_CATEGORIES, type JobResource } from "@/lib/resources";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/layout/Panel";
import { TiltCard } from "@/components/layout/TiltCard";

// Full set of tags actually present across RESOURCE_CATEGORIES, in a stable
// display order — computed once at module load since the data is static.
const ALL_TAGS: string[] = Array.from(
  new Set(
    RESOURCE_CATEGORIES.flatMap((cat) => cat.resources.flatMap((r) => r.tags)),
  ),
);

// Every resource in canonical order, used to build the favourites section so its
// cards never reorder as entries are toggled.
const ALL_RESOURCES: JobResource[] = RESOURCE_CATEGORIES.flatMap(
  (cat) => cat.resources,
);

function ResourceCard({
  resource,
  isFavourite,
  onToggleFavourite,
}: {
  resource: JobResource;
  isFavourite: boolean;
  onToggleFavourite: () => void;
}) {
  const { t } = useI18n();
  const favLabel = isFavourite
    ? t("resources.favouriteRemove")
    : t("resources.favouriteAdd");

  // The star has to be a *sibling* of the link, not a child: an <a> may not
  // contain interactive descendants, so a nested button would be invalid HTML and
  // its clicks would fight the link. `group-hover` on the card keeps the border
  // highlight working while the cursor is over the star.
  // h-full on both the wrapper and the link makes every card fill its grid row,
  // so a row's cards share one height regardless of description length; the tag
  // row is pushed to the bottom with mt-auto so those line up across cards too.
  return (
    <TiltCard className="group relative h-full">
      <a
        href={resource.url}
        target="_blank"
        rel="noopener noreferrer"
        className="flex h-full cursor-pointer flex-col rounded-[12px] p-3.5 no-underline transition-colors group-hover:border-(--accent) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--accent)"
      >
        <span className="block pr-7 font-semibold text-(--fg)">
          {resource.name}
        </span>
        <p className="mt-1 mb-2 text-[13px] text-(--muted)">
          {t(resource.descKey)}
        </p>
        <div className="mt-auto flex flex-wrap gap-1.5">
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
      </a>
      <button
        type="button"
        onClick={onToggleFavourite}
        aria-pressed={isFavourite}
        aria-label={favLabel}
        title={favLabel}
        className="absolute top-2.5 right-2.5 flex size-7 cursor-pointer items-center justify-center rounded-full text-(--muted) transition-colors hover:bg-(--chip) hover:text-(--fg) focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-(--accent)"
      >
        <Star
          size={15}
          className={
            "inline shrink-0" + (isFavourite ? " text-(--accent-text)" : "")
          }
          fill={isFavourite ? "currentColor" : "none"}
        />
      </button>
    </TiltCard>
  );
}

export function ResourcesTab() {
  const { t } = useI18n();
  const { isFavourite, toggle } = useFavourites();
  const [activeTags, setActiveTags] = useState<string[]>([]);

  const toggleTag = (tag: string) => {
    setActiveTags((prev) =>
      prev.includes(tag) ? prev.filter((tg) => tg !== tag) : [...prev, tag],
    );
  };

  // Favourites are *moved*, not copied: a starred resource leaves its category
  // and appears only in the Favourites section, so no card is ever on screen
  // twice. A category that loses all of its entries this way is dropped.
  //
  // The favourites list is built by walking the canonical resource order rather
  // than the stored map, so cards keep their position as entries are toggled and
  // an id left over from a resource since removed simply never renders.
  //
  // Tag filters apply to both — a filter reads as a global "show only these".
  const { favourites, categories } = useMemo(() => {
    const matchesTags = (r: JobResource) =>
      activeTags.length === 0 || r.tags.some((tag) => activeTags.includes(tag));

    return {
      favourites: ALL_RESOURCES.filter(
        (r) => isFavourite(r.id) && matchesTags(r),
      ),
      categories: RESOURCE_CATEGORIES.map((cat) => ({
        ...cat,
        resources: cat.resources.filter(
          (r) => !isFavourite(r.id) && matchesTags(r),
        ),
      })).filter((cat) => cat.resources.length > 0),
    };
  }, [activeTags, isFavourite]);

  return (
    <div>
      <Panel title={t("tabs.resources")} className="mb-4">
        <div className="flex flex-wrap gap-1.5">
          <Button
            variant={activeTags.length === 0 ? "default" : "outline"}
            size="sm"
            onClick={() => setActiveTags([])}
            className="h-7 rounded-full text-[12px]"
          >
            {t("resources.filterAll")}
          </Button>
          {ALL_TAGS.map((tag) => (
            <Button
              key={tag}
              variant={activeTags.includes(tag) ? "default" : "outline"}
              size="sm"
              onClick={() => toggleTag(tag)}
              className="h-7 rounded-full text-[12px]"
            >
              {t(`resources.tag.${tag}`)}
            </Button>
          ))}
        </div>
      </Panel>

      <div className="flex flex-col gap-5">
        {favourites.length > 0 ? (
          <Panel
            title={t("resources.favourites")}
            icon={
              <Star
                size={13}
                className="inline shrink-0 text-(--accent-text)"
                fill="currentColor"
              />
            }
            count={favourites.length}
          >
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {favourites.map((resource) => (
                <ResourceCard
                  key={resource.id}
                  resource={resource}
                  isFavourite
                  onToggleFavourite={() => toggle(resource.id)}
                />
              ))}
            </div>
          </Panel>
        ) : null}

        {categories.map((cat) => (
          <Panel
            key={cat.id}
            title={t(cat.labelKey)}
            count={cat.resources.length}
          >
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {cat.resources.map((resource) => (
                <ResourceCard
                  key={resource.id}
                  resource={resource}
                  isFavourite={isFavourite(resource.id)}
                  onToggleFavourite={() => toggle(resource.id)}
                />
              ))}
            </div>
          </Panel>
        ))}
      </div>
    </div>
  );
}
