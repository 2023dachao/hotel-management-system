import type { ReactNode } from "react";
import { Building2, DoorOpen, Hotel, ShieldCheck, UsersRound } from "lucide-react";
import { EmployeeStatus, HotelStatus } from "@prisma/client";
import { requirePlatformPagePermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

const dateFormatter = new Intl.DateTimeFormat("zh-CN", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit"
});

export default async function PlatformDashboardPage() {
  await requirePlatformPagePermission("platform-dashboard.view");

  const [
    hotelCount,
    activeHotelCount,
    inactiveHotelCount,
    employeeCount,
    roomCount,
    recentHotels
  ] = await Promise.all([
    prisma.hotel.count(),
    prisma.hotel.count({
      where: {
        status: HotelStatus.ACTIVE
      }
    }),
    prisma.hotel.count({
      where: {
        status: HotelStatus.INACTIVE
      }
    }),
    prisma.employee.count({
      where: {
        hotelId: {
          not: null
        },
        status: EmployeeStatus.ACTIVE
      }
    }),
    prisma.room.count(),
    prisma.hotel.findMany({
      take: 6,
      orderBy: {
        createdAt: "desc"
      },
      include: {
        _count: {
          select: {
            employees: true,
            rooms: true
          }
        }
      }
    })
  ]);

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-medium text-slate-500">平台后台</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-normal text-slate-950">
          平台首页
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          查看全平台酒店数量、启用状态、员工规模和房间规模。
        </p>
      </div>

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        <StatCard
          title="酒店总数"
          value={hotelCount.toString()}
          helper="全部入驻酒店"
          icon={<Hotel className="h-5 w-5" aria-hidden="true" />}
        />
        <StatCard
          title="启用酒店"
          value={activeHotelCount.toString()}
          helper="可正常登录使用"
          icon={<ShieldCheck className="h-5 w-5" aria-hidden="true" />}
        />
        <StatCard
          title="禁用酒店"
          value={inactiveHotelCount.toString()}
          helper="员工不可登录"
          icon={<Building2 className="h-5 w-5" aria-hidden="true" />}
        />
        <StatCard
          title="启用员工"
          value={employeeCount.toString()}
          helper="不含平台账号"
          icon={<UsersRound className="h-5 w-5" aria-hidden="true" />}
        />
        <StatCard
          title="房间总数"
          value={roomCount.toString()}
          helper="所有酒店房间"
          icon={<DoorOpen className="h-5 w-5" aria-hidden="true" />}
        />
      </section>

      <section className="rounded-lg border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-6 py-4">
          <h2 className="text-base font-semibold tracking-normal text-slate-950">
            最近创建酒店
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            展示最近加入平台的酒店主体和基础规模。
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-6 py-3 font-medium">酒店名称</th>
                <th className="px-6 py-3 font-medium">状态</th>
                <th className="px-6 py-3 font-medium">套餐</th>
                <th className="px-6 py-3 font-medium">员工数</th>
                <th className="px-6 py-3 font-medium">房间数</th>
                <th className="px-6 py-3 font-medium">创建时间</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {recentHotels.map((hotel) => (
                <tr key={hotel.id} className="bg-white">
                  <td className="px-6 py-4 font-medium text-slate-950">
                    {hotel.name}
                  </td>
                  <td className="px-6 py-4">
                    <span
                      className={cn(
                        "inline-flex rounded-md px-2 py-1 text-xs font-medium ring-1 ring-inset",
                        hotel.status === HotelStatus.ACTIVE
                          ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                          : "bg-slate-100 text-slate-600 ring-slate-200"
                      )}
                    >
                      {hotel.status === HotelStatus.ACTIVE ? "启用" : "禁用"}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-slate-600">{hotel.planName}</td>
                  <td className="px-6 py-4 text-slate-600">
                    {hotel._count.employees}
                  </td>
                  <td className="px-6 py-4 text-slate-600">
                    {hotel._count.rooms}
                  </td>
                  <td className="px-6 py-4 text-slate-600">
                    {dateFormatter.format(hotel.createdAt)}
                  </td>
                </tr>
              ))}
              {recentHotels.length === 0 ? (
                <tr>
                  <td className="px-6 py-12 text-center text-slate-500" colSpan={6}>
                    暂无酒店数据
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function StatCard({
  title,
  value,
  helper,
  icon
}: {
  title: string;
  value: string;
  helper: string;
  icon: ReactNode;
}) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-slate-500">{title}</p>
        <div className="flex h-9 w-9 items-center justify-center rounded-md bg-slate-100 text-slate-700">
          {icon}
        </div>
      </div>
      <p className="mt-4 text-2xl font-semibold tracking-normal text-slate-950">
        {value}
      </p>
      <p className="mt-2 text-xs text-slate-500">{helper}</p>
    </div>
  );
}
