import { HotelStatus } from "@prisma/client";
import { requirePlatformPagePermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { serializeHotelSettings } from "@/lib/settings-api";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

const priceFormatter = new Intl.NumberFormat("zh-CN", {
  style: "currency",
  currency: "CNY"
});

export default async function PlatformSettingsPage() {
  await requirePlatformPagePermission("platform-settings.view");

  const hotels = await prisma.hotel.findMany({
    orderBy: {
      createdAt: "desc"
    },
    include: {
      setting: true
    }
  });

  const settings = hotels.map(serializeHotelSettings);

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-medium text-slate-500">平台后台</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-normal text-slate-950">
          酒店设置查看
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          平台超级管理员只读查看各酒店系统设置，避免误改酒店业务配置。
        </p>
      </div>

      <section className="rounded-lg border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-6 py-4">
          <h2 className="text-base font-semibold tracking-normal text-slate-950">
            设置列表
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            共 {settings.length} 家酒店，平台后台不提供直接修改入口。
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1100px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-6 py-3 font-medium">酒店</th>
                <th className="px-6 py-3 font-medium">状态</th>
                <th className="px-6 py-3 font-medium">联系人</th>
                <th className="px-6 py-3 font-medium">前台电话</th>
                <th className="px-6 py-3 font-medium">默认时间</th>
                <th className="px-6 py-3 font-medium">押金</th>
                <th className="px-6 py-3 font-medium">业务开关</th>
                <th className="px-6 py-3 font-medium">小票抬头</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {hotels.map((hotel, index) => {
                const item = settings[index];

                return (
                  <tr key={hotel.id} className="bg-white">
                    <td className="px-6 py-4">
                      <div className="font-medium text-slate-950">
                        {item.hotelName}
                      </div>
                      <div className="mt-1 max-w-[260px] truncate text-xs text-slate-500">
                        {item.address || "未填写地址"}
                      </div>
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
                    <td className="px-6 py-4 text-slate-600">
                      {item.contactName || "-"}
                    </td>
                    <td className="px-6 py-4 text-slate-600">
                      {item.frontDeskPhone || "-"}
                    </td>
                    <td className="px-6 py-4 text-slate-600">
                      入住 {item.defaultCheckInTime} / 退房{" "}
                      {item.defaultCheckOutTime}
                    </td>
                    <td className="px-6 py-4 text-slate-600">
                      {item.enableDeposit
                        ? priceFormatter.format(item.defaultDepositAmount)
                        : "未启用"}
                    </td>
                    <td className="px-6 py-4 text-slate-600">
                      预订 {item.enableReservation ? "开" : "关"} / 财务{" "}
                      {item.enableFinance ? "开" : "关"}
                    </td>
                    <td className="px-6 py-4 text-slate-600">
                      {item.receiptTitle || "-"}
                    </td>
                  </tr>
                );
              })}
              {settings.length === 0 ? (
                <tr>
                  <td className="px-6 py-12 text-center text-slate-500" colSpan={8}>
                    暂无酒店设置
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
