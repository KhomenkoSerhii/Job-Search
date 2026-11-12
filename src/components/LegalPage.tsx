"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useI18n } from "@/hooks/useI18n";
import { LEGAL_DOCS, type LegalSlug } from "@/lib/legal";

// Renders one legal document in the active interface language. The route files
// stay server components so they can export metadata; this client part exists
// only because the language lives in the browser.
export function LegalPage({ slug }: { slug: LegalSlug }) {
  const { t, lang } = useI18n();
  const doc = LEGAL_DOCS[slug][lang];

  return (
    <div className="bg-(--bg) px-4 py-7 text-(--fg)">
      <div className="panel mx-auto w-full max-w-[760px] p-6 sm:p-8">
        <Link
          href="/"
          className="mb-5 inline-flex items-center gap-1.5 text-[13px] text-(--muted) no-underline hover:text-(--fg)"
        >
          <ArrowLeft size={14} className="inline shrink-0" /> {t("legal.back")}
        </Link>

        <h1 className="text-[24px] font-semibold tracking-[-0.3px]">{doc.title}</h1>
        <div className="mt-1 text-[12.5px] text-(--muted)">
          {t("legal.updated")}: {doc.updated}
        </div>
        <p className="mt-4 text-[14px] leading-relaxed text-(--fg)">{doc.intro}</p>

        <div className="mt-7 flex flex-col gap-6">
          {doc.blocks.map((block) => (
            <section key={block.heading}>
              <h2 className="mb-2 text-[15px] font-semibold">{block.heading}</h2>
              {block.paragraphs?.map((text) => (
                <p key={text} className="mb-2 text-[13.5px] leading-relaxed text-(--muted)">
                  {text}
                </p>
              ))}
              {block.bullets ? (
                <ul className="mt-1 list-disc space-y-1 pl-5 text-[13.5px] leading-relaxed text-(--muted)">
                  {block.bullets.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              ) : null}
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
