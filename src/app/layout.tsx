import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { I18nProvider } from "@/hooks/useI18n";
import { MotionProvider } from "@/components/layout/MotionProvider";
import { QueryProvider } from "@/components/QueryProvider";
import { Footer } from "@/components/Footer";
import { SITE_URL, SITE_NAME, SITE_DESCRIPTION } from "@/lib/site";
import { SkeletonTheme } from "react-loading-skeleton";
import "react-loading-skeleton/dist/skeleton.css";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: SITE_NAME,
    template: `%s · ${SITE_NAME}`,
  },
  description: SITE_DESCRIPTION,
  keywords: [
    "job search",
    "пошук вакансій",
    "ATS",
    "Ashby",
    "Lever",
    "Greenhouse",
    "Workable",
    "job board aggregator",
    "AI job scoring",
  ],
  applicationName: SITE_NAME,
  authors: [{ name: "Serhii Kh" }],
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    url: SITE_URL,
    siteName: SITE_NAME,
    title: SITE_NAME,
    description: SITE_DESCRIPTION,
    locale: "uk_UA",
    images: [{ url: "/icon.svg", width: 128, height: 128 }],
  },
  twitter: {
    card: "summary",
    title: SITE_NAME,
    description: SITE_DESCRIPTION,
  },
  // A private app: nothing to index.
  robots: {
    index: false,
    follow: false,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="uk"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      {/* suppressHydrationWarning: браузерні розширення (ColorZilla тощо)
          дописують атрибути на <body> до гідратації — це не наш markup */}
      {/* flex column + flex-1 on the content: the footer then sits after the
          content on long pages and is pushed to the bottom edge on short ones,
          without ever overlaying anything. */}
      <body className="flex min-h-full flex-col" suppressHydrationWarning>
        <I18nProvider>
          <QueryProvider>
            <MotionProvider>
              <SkeletonTheme baseColor="var(--chip)" highlightColor="var(--card)" borderRadius="0.375rem">
                <div className="flex-1">{children}</div>
                <Footer />
              </SkeletonTheme>
            </MotionProvider>
          </QueryProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
