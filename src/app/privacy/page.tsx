import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "What Job Search Builder stores, what reaches the server, and which third parties are involved.",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyRoute() {
  return <LegalPage slug="privacy" />;
}
