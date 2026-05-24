import type { ReactNode } from "react";
import { BarChart3, Building2, DoorOpen, ReceiptText, UsersRound } from "lucide-react";
import { EmployeeStatus, HotelStatus } from "@prisma/client";
import { requirePlatformPagePermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { toNumber } from "@/lib/room-type-api";

export const dynamic = "force-dynamic";

const currencyFormatter = new Intl.NumberFormat("zh-CN", {
  style: "currency",
  currency: "CNY"
});

export default async function PlatformStatsPage() {
  await requirePlatformPagePermission("platform-stats.view");

  const [hotelsByStatus, employeesByStatus, roomCount, revenueAggregate, topHotels] =
    await Promise.all([
      prisma.hotel.groupBy({
        by: ["status"],
        _count: {
          _all: true
        }
      }),
      prisma.employee.groupBy({
        by: ["status"],
        where: {
          hotelId: {
            not: null
          }
        },
        _count: {
          _all: true
        }
      }),
      prisma.room.count(),
      prisma.financeTransaction.aggregate({
        where: {
          isRevenue: true
        },
        _sum: {
          incomeAmount: true
        }
      }),
      prisma.hotel.findMany({
        orderBy: {
          rooms: {
            _count: "desc"
          }
        },
        take: 8,
        include: {
          _count: {
            select: {
              employees: true,
              rooms: true,
              reservations: true,
              checkIns: true
            }
          }
        }
      })
    ]);

  const activeHotels =
    hotelsByStatus.find((item) => item.status === HotelStatus.ACTIVE)?._count._all ??
    0;
  const inactiveHotels =
    hotelsByStatus.find((item) => item.status === HotelStatus.INACTIVE)?._count
      ._all ?? 0;
  const activeEmployees =
    employeesByStatus.find((item) => item.status === EmployeeStatus.ACTIVE)?._count
      ._all ?? 0;
  const totalRevenue = toNumber(revenueAggregate._sum.incomeAmount) ?? 0;

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-medium text-slate-500">平台后台</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-normal text-slate-950">
          系统使用统计
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          查看全平台酒店、员工、房间和经营流水的总体规模。
        </p>
      </div>

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        <Metric title="启用酒店" value={activeHotels.toString()} icon={<Building2 className="h-5 w-5" aria-hidden="true" />} />
        <Metric title="禁用酒店" value={inactiveHotels.toString()} icon={<BarChart3 className="h-5 w-5" aria-hidden="true" />} />
        <Metric title="启用员工" value={activeEmployees.toString()} icon={<UsersRound className="h-5 w-5" aria-hidden="true" />} />
        <Metric title="房间总数" value={roomCount.toString()} icon={<DoorOpen className="h-5 w-5" aria-hidden="true" />} />
        <Metric title="累计营收" value={currencyFormatter.format(totalRevenue)} icon={<ReceiptText className="h-5 w-5" aria-hidden="true" />} />
      </section>

      <section className="rounded-lg border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-6 py-4">
          <h2 className="text-base font-semibold tracking-normal text-slate-950">
            酒店使用排行
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            按房间数量展示酒店规模，并附带员工、预订、入住记录数量。
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-6 py-3 font-medium">酒店</th>
                <th className="px-6 py-3 font-medium">员工</th>
                <th className="px-6 py-3 font-medium">房间</th>
                <th className="px-6 py-3 font-medium">预订</th>
                <th className="px-6 py-3 font-medium">入住</th>
                <th className="px-6 py-3 font-medium">状态</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {topHotels.map((hotel) => (
                <tr key={hotel.id} className="bg-white">
                  <td className="px-6 py-4 font-medium text-slate-950">
                    {hotel.name}
                  </td>
                  <td className="px-6 py-4 text-slate-600">
                    {hotel._count.employees}
                  </td>
                  <td className="px-6 py-4 text-slate-600">
                    {hotel._count.rooms}
                  </td>
                  <td className="px-6 py-4 text-slate-600">
                    {hotel._count.reservations}
                  </td>
                  <td className="px-6 py-4 text-slate-600">
                    {hotel._count.checkIns}
                  </td>
                  <td className="px-6 py-4 text-slate-600">
                    {hotel.status === HotelStatus.ACTIVE ? "启用" : "禁用"}
                  </td>
                </tr>
              ))}
              {topHotels.length === 0 ? (
                <tr>
                  <td className="px-6 py-12 text-center text-slate-500" colSpan={6}>
                    暂无统计数据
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

function Metric({
  title,
  value,
  icon
}: {
  title: string;
  value: string;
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
    </div>
  );
}
