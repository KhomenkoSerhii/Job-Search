import { cookies } from "next/headers";
import Home from "./Home";
import { DemoModeProvider } from "@/components/demo/DemoMode";
import { GUEST_COOKIE } from "@/lib/app-gate";
import { guestExpiry } from "@/lib/direct/guest";

/** The cookie is httpOnly and signed: only the server decides whether this is a guest and until when. */
export default async function Page() {
  const until = guestExpiry((await cookies()).get(GUEST_COOKIE)?.value);
  return <DemoModeProvider demo={until !== null} until={until}><Home /></DemoModeProvider>;
}
