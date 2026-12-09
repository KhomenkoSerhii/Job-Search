import type { Metadata } from "next";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Вхід", robots: { index: false, follow: false } };

/** The only page served without the owner key (src/proxy.ts). It holds no app code or data. */
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  const expired = (await searchParams).guest === "expired";
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-16">
      <LoginForm notice={expired ? "Гостьові 10 хвилин закінчилися. Наступний гостьовий вхід — через добу." : undefined} />
    </main>
  );
}
