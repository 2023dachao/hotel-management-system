"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BadgeDollarSign,
  BedDouble,
  CalendarDays,
  ClipboardCheck,
  DatabaseBackup,
  DoorOpen,
  FileSpreadsheet,
  History,
  Hotel,
  LayoutDashboard,
  LogOut,
  Settings,
  ShieldCheck,
  Users,
  UserRoundCog
} from "lucide-react";
import type { CurrentUser } from "@/lib/auth";
import { cn } from "@/lib/utils";

const menuItems = [
  {
    title: "仪表盘",
    href: "/dashboard",
    permission: "dashboard.view",
    icon: LayoutDashboard
  },
  {
    title: "房间管理",
    href: "/rooms",
    permission: "rooms.view",
    icon: DoorOpen
  },
  {
    title: "房型管理",
    href: "/room-types",
    permission: "room-types.view",
    icon: BedDouble
  },
  {
    title: "入住管理",
    href: "/check-ins",
    permission: "check-ins.view",
    icon: ClipboardCheck
  },
  {
    title: "退房管理",
    href: "/check-outs",
    permission: "check-outs.view",
    icon: LogOut
  },
  {
    title: "预订管理",
    href: "/reservations",
    permission: "reservations.view",
    icon: CalendarDays
  },
  {
    title: "客户管理",
    href: "/guests",
    permission: "guests.view",
    icon: Users
  },
  {
    title: "员工管理",
    href: "/employees",
    permission: "employees.view",
    icon: UserRoundCog
  },
  {
    title: "财务统计",
    href: "/finance",
    permission: "finance.view",
    icon: BadgeDollarSign
  },
  {
    title: "报表中心",
    href: "/reports",
    permission: "reports.view",
    icon: FileSpreadsheet
  },
  {
    title: "数据备份",
    href: "/backups",
    permission: "backups.view",
    icon: DatabaseBackup
  },
  {
    title: "系统设置",
    href: "/settings",
    permission: "settings.view",
    icon: Settings
  },
  {
    title: "操作日志",
    href: "/operation-logs",
    permission: "operation-logs.view",
    icon: History
  },
  {
    title: "权限管理",
    href: "/permissions",
    permission: "permissions.view",
    icon: ShieldCheck
  }
];

function isActive(pathname: string, href: string) {
  if (href === "/dashboard") {
    return pathname === href;
  }

  return pathname === href || pathname.startsWith(`${href}/`);
}

export function Sidebar({ user }: { user: CurrentUser }) {
  const pathname = usePathname();
  const visibleMenuItems = menuItems.filter((item) =>
    user.permissions.includes(item.permission)
  );

  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 border-r border-slate-200 bg-white md:flex md:flex-col">
      <div className="flex h-16 items-center gap-3 border-b border-slate-200 px-5">
        <div className="flex h-10 w-10 items-center justify-center rounded-md bg-primary text-primary-foreground">
          <Hotel className="h-5 w-5" aria-hidden="true" />
        </div>
        <div>
          <p className="text-sm font-medium text-slate-500">Single Hotel PMS</p>
          <h1 className="truncate text-base font-semibold tracking-normal">
            {user.hotelName ?? "酒店管理系统"}
          </h1>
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
                "flex h-10 items-center gap-3 rounded-md px-3 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-950",
                active && "bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground"
              )}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{item.title}</span>
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-slate-200 px-5 py-4">
        <div className="rounded-md bg-slate-50 px-3 py-3">
          <p className="text-xs font-medium text-slate-500">当前版本</p>
          <p className="mt-1 text-sm font-semibold text-slate-900">MVP 初始化版</p>
        </div>
      </div>
    </aside>
  );
}
