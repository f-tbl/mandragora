import { Suspense } from "react";
import { AppNav, NavShell } from "./_components/app-nav";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex flex-1 flex-col lg:flex-row">
      {/* The active item depends on the URL, which isn't known when prerendering. */}
      <Suspense fallback={<NavShell pathname={null} />}>
        <AppNav />
      </Suspense>
      <div className="flex min-w-0 flex-1 flex-col">{children}</div>
    </div>
  );
}
