import type { CurrentUser } from "@/lib/auth";
import { Sidebar } from "./sidebar";
import { TopNav } from "./top-nav";

type DashboardShellProps = {
  user: CurrentUser;
  children: React.ReactNode;
};

export function DashboardShell({ user, children }: DashboardShellProps) {
  return (
    <div className="min-h-screen bg-slate-100 text-slate-950">
      <Sidebar user={user} />
      <div className="min-h-screen md:pl-64">
        <TopNav user={user} />
        <main className="px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
