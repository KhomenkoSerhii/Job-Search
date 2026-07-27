import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";

// Server component so the route can carry metadata; the document itself renders
// client-side because the language preference lives in the browser.
export const metadata: Metadata = {
  title: "Terms of Service",
  description: "Terms of use for Job Search Builder.",
  alternates: { canonical: "/terms" },
};

export default function TermsRoute() {
  return <LegalPage slug="terms" />;
}
