import { CalendarDays, Hotel } from "lucide-react";
import type { CurrentUser } from "@/lib/auth";
import { LogoutButton } from "./logout-button";

type TopNavProps = {
  user: CurrentUser;
};

function formatToday() {
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short"
  }).format(new Date());
}

export function TopNav({ user }: TopNavProps) {
  const roleNames =
    user.roles.length > 0 ? user.roles.map((role) => role.roleName).join("、") : "未分配角色";

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="flex h-16 items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-md bg-primary text-primary-foreground md:hidden">
            <Hotel className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-sm text-slate-500">后台管理</p>
            <h2 className="truncate text-base font-semibold tracking-normal text-slate-950">
              {user.hotelName ?? "酒店运营工作台"}
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="hidden items-center gap-2 rounded-md border border-slate-200 px-3 py-2 text-sm text-slate-600 lg:flex">
            <CalendarDays className="h-4 w-4" aria-hidden="true" />
            {formatToday()}
          </div>

          <div className="hidden text-right sm:block">
            <p className="text-sm font-medium text-slate-950">{user.employeeName}</p>
            <p className="text-xs text-slate-500">{roleNames}</p>
          </div>

          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-900 text-sm font-semibold text-white">
            {user.employeeName.slice(0, 1)}
          </div>

          <LogoutButton />
        </div>
      </div>
    </header>
  );
}
