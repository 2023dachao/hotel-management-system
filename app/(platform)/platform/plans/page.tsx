import { Layers } from "lucide-react";
import { HotelStatus } from "@prisma/client";
import { requirePlatformPagePermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function PlatformPlansPage() {
  await requirePlatformPagePermission("platform-plans.view");

  const plans = await prisma.hotel.groupBy({
    by: ["planName"],
    _count: {
      _all: true
    },
    orderBy: {
      planName: "asc"
    }
  });

  const activePlans = await prisma.hotel.groupBy({
    by: ["planName"],
    where: {
      status: HotelStatus.ACTIVE
    },
    _count: {
      _all: true
    }
  });

  const activeCountMap = new Map(
    activePlans.map((item) => [item.planName, item._count._all])
  );

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-medium text-slate-500">平台后台</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-normal text-slate-950">
          套餐管理
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          当前版本先维护酒店套餐版本字段，并统计各套餐使用情况。
        </p>
      </div>

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {plans.map((plan) => (
          <div
            key={plan.planName}
            className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold tracking-normal text-slate-950">
                  {plan.planName}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {activeCountMap.get(plan.planName) ?? 0} 家启用酒店
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-md bg-slate-100 text-slate-700">
                <Layers className="h-5 w-5" aria-hidden="true" />
              </div>
            </div>
            <p className="mt-5 text-2xl font-semibold tracking-normal text-slate-950">
              {plan._count._all}
            </p>
            <p className="mt-1 text-xs text-slate-500">使用该套餐的酒店总数</p>
          </div>
        ))}
        {plans.length === 0 ? (
          <div className="rounded-lg border border-slate-200 bg-white p-6 text-sm text-slate-500 shadow-sm">
            暂无套餐数据
          </div>
        ) : null}
      </section>
    </div>
  );
}
