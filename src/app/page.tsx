import { cookies } from "next/headers";
import Home from "./Home";
import { DemoModeProvider } from "@/components/demo/DemoMode";
import { GUEST_COOKIE } from "@/lib/app-gate";

/** The cookie is httpOnly: only the server decides whether the UI is in demo mode. */
export default async function Page() {
  const isDemo = (await cookies()).get(GUEST_COOKIE)?.value === "1";
  return <DemoModeProvider demo={isDemo}><Home /></DemoModeProvider>;
}
