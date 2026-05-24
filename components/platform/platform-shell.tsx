"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import {
  Activity,
  BarChart3,
  Building2,
  ClipboardList,
  DatabaseBackup,
  FileSpreadsheet,
  Layers,
  LayoutDashboard,
  Settings,
  Shield,
  UsersRound
} from "lucide-react";
import type { CurrentUser } from "@/lib/auth";
import { LogoutButton } from "@/components/dashboard/logout-button";
import { cn } from "@/lib/utils";

const menuItems = [
  {
    title: "平台首页",
    href: "/platform",
    permission: "platform-dashboard.view",
    icon: LayoutDashboard
  },
  {
    title: "酒店管理",
    href: "/platform/hotels",
    permission: "platform-hotels.view",
    icon: Building2
  },
  {
    title: "酒店账号管理",
    href: "/platform/accounts",
    permission: "platform-accounts.view",
    icon: UsersRound
  },
  {
    title: "套餐管理",
    href: "/platform/plans",
    permission: "platform-plans.view",
    icon: Layers
  },
  {
    title: "系统使用统计",
    href: "/platform/stats",
    permission: "platform-stats.view",
    icon: BarChart3
  },
  {
    title: "酒店报表概览",
    href: "/platform/reports",
    permission: "platform-reports.view",
    icon: FileSpreadsheet
  },
  {
    title: "数据备份概览",
    href: "/platform/backups",
    permission: "platform-backups.view",
    icon: DatabaseBackup
  },
  {
    title: "平台操作日志",
    href: "/platform/logs",
    permission: "platform-logs.view",
    icon: ClipboardList
  },
  {
    title: "酒店设置查看",
    href: "/platform/settings",
    permission: "platform-settings.view",
    icon: Settings
  }
];

function isActive(pathname: string, href: string) {
  if (href === "/platform") {
    return pathname === href;
  }

  return pathname === href || pathname.startsWith(`${href}/`);
}

export function PlatformShell({
  user,
  children
}: {
  user: CurrentUser;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const visibleMenuItems = menuItems.filter((item) =>
    user.permissions.includes(item.permission)
  );

  return (
    <div className="min-h-screen bg-slate-50">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 border-r border-slate-200 bg-slate-950 text-white md:flex md:flex-col">
        <div className="flex h-16 items-center gap-3 border-b border-white/10 px-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-md bg-white text-slate-950">
            <Shield className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-xs text-slate-400">SaaS Console</p>
            <h1 className="text-base font-semibold tracking-normal">平台管理后台</h1>
          </div>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4">
          {visibleMenuItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(pathname, item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex h-10 items-center gap-3 rounded-md px-3 text-sm font-medium text-slate-300 transition-colors hover:bg-white/10 hover:text-white",
                  active && "bg-white text-slate-950 hover:bg-white hover:text-slate-950"
                )}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{item.title}</span>
              </Link>
            );
          })}
        </nav>
      </aside>

      <div className="min-h-screen md:pl-64">
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
          <div className="flex h-16 items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-md bg-slate-950 text-white md:hidden">
                <Shield className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <p className="text-sm text-slate-500">平台运营方</p>
                <h2 className="text-base font-semibold tracking-normal text-slate-950">
                  多酒店 SaaS 管理控制台
                </h2>
              </div>
            </div>

            <div className="flex items-center gap-4">
              <div className="hidden items-center gap-2 rounded-md border border-slate-200 px-3 py-2 text-sm text-slate-600 lg:flex">
                <Activity className="h-4 w-4" aria-hidden="true" />
                平台模式
              </div>
              <div className="hidden text-right sm:block">
                <p className="text-sm font-medium text-slate-950">
                  {user.employeeName}
                </p>
                <p className="text-xs text-slate-500">SUPER_ADMIN</p>
              </div>
              <LogoutButton />
            </div>
          </div>
        </header>

        <main className="px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
