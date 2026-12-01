"use client";

import dynamic from "next/dynamic";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useI18n } from "@/hooks/useI18n";

const ResourcesTab = dynamic(() => import("@/components/ResourcesTab").then((mod) => mod.ResourcesTab));

/** Curated job-search links, opened from the header instead of a top-level tab. */
export function ResourcesDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useI18n();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] max-w-4xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t("nav.resources")}</DialogTitle>
          <DialogDescription>{t("tour.resources.body")}</DialogDescription>
        </DialogHeader>
        {open ? <ResourcesTab /> : null}
      </DialogContent>
    </Dialog>
  );
}
