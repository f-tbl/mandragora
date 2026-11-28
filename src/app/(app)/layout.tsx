import { Suspense } from "react";
import { getRiskPulse } from "@/controllers/risk";
import { AuthError, requireSession } from "@/lib/auth/require-session";
import { AppNav, NavShell } from "./_components/app-nav";

/** The nav with the new-alerts badge; the badge is optional, so a failure leaves it out. */
async function Nav() {
  const session = await requireSession().catch((err) => {
    if (err instanceof AuthError) return null;
    throw err;
  });
  const pulse = session ? await getRiskPulse(session).catch(() => null) : null;
  return <AppNav pulse={pulse} />;
}

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex flex-1 flex-col lg:flex-row">
      {/* The active item depends on the URL and the badge on the session: both at request time. */}
      <Suspense fallback={<NavShell pathname={null} />}>
        <Nav />
      </Suspense>
      <div className="flex min-w-0 flex-1 flex-col">{children}</div>
    </div>
  );
}
