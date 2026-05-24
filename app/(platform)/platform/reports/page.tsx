import type { ReactNode } from "react";
import { BarChart3, Building2, CalendarDays, ReceiptText, WalletCards } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { requirePlatformPagePermission } from "@/lib/permissions";
import { getPlatformHotelReportOverview } from "@/lib/reports";

export const dynamic = "force-dynamic";

const currencyFormatter = new Intl.NumberFormat("zh-CN", {
  style: "currency",
  currency: "CNY"
});

type PageProps = {
  searchParams?: {
    startDate?: string;
    endDate?: string;
  };
};

export default async function PlatformReportsPage({ searchParams }: PageProps) {
  await requirePlatformPagePermission("platform-reports.view");

  const today = toDateInput(new Date());
  const startDate = normalizeDate(searchParams?.startDate) ?? today;
  const endDate = normalizeDate(searchParams?.endDate) ?? today;
  const rows = await getPlatformHotelReportOverview(startDate, endDate);
  const summary = rows.reduce(
    (result, row) => {
      result.totalRevenue += row.totalRevenue;
      result.checkInCount += row.checkInCount;
      result.checkOutCount += row.checkOutCount;
      result.reservationCount += row.reservationCount;
      result.depositBalance += row.depositBalance;
      result.roomCount += row.roomCount;
      return result;
    },
    {
      totalRevenue: 0,
      checkInCount: 0,
      checkOutCount: 0,
      reservationCount: 0,
      depositBalance: 0,
      roomCount: 0
    }
  );

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-medium text-slate-500">平台后台</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-normal text-slate-950">
          酒店报表概览
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          按酒店独立汇总经营数据，平台侧只展示概览，不混合进入酒店业务后台。
        </p>
      </div>

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        <Metric
          title="酒店数量"
          value={rows.length.toString()}
          icon={<Building2 className="h-5 w-5" aria-hidden="true" />}
        />
        <Metric
          title="总收入"
          value={currencyFormatter.format(summary.totalRevenue)}
          icon={<ReceiptText className="h-5 w-5" aria-hidden="true" />}
        />
        <Metric
          title="入住数"
          value={summary.checkInCount.toString()}
          icon={<CalendarDays className="h-5 w-5" aria-hidden="true" />}
        />
        <Metric
          title="预订数"
          value={summary.reservationCount.toString()}
          icon={<BarChart3 className="h-5 w-5" aria-hidden="true" />}
        />
        <Metric
          title="押金余额"
          value={currencyFormatter.format(summary.depositBalance)}
          icon={<WalletCards className="h-5 w-5" aria-hidden="true" />}
        />
      </section>

      <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
        <form className="grid gap-4 md:grid-cols-3 xl:grid-cols-5">
          <div className="space-y-2">
            <Label htmlFor="platformReportStartDate">开始日期</Label>
            <Input
              id="platformReportStartDate"
              name="startDate"
              type="date"
              defaultValue={startDate}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="platformReportEndDate">结束日期</Label>
            <Input
              id="platformReportEndDate"
              name="endDate"
              type="date"
              defaultValue={endDate}
            />
          </div>
          <div className="flex items-end">
            <Button type="submit">查询</Button>
          </div>
        </form>
      </section>

      <section className="rounded-lg border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-6 py-4">
          <h2 className="text-base font-semibold tracking-normal text-slate-950">
            酒店经营概览
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            当前显示 {rows.length} 家酒店，日期 {startDate} 至 {endDate}。
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-6 py-3 font-medium">酒店</th>
                <th className="px-6 py-3 text-right font-medium">营业收入</th>
                <th className="px-6 py-3 text-right font-medium">入住数</th>
                <th className="px-6 py-3 text-right font-medium">退房数</th>
                <th className="px-6 py-3 text-right font-medium">预订数</th>
                <th className="px-6 py-3 text-right font-medium">押金余额</th>
                <th className="px-6 py-3 text-right font-medium">房间数</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {rows.map((row) => (
                <tr key={row.hotelId} className="bg-white">
                  <td className="px-6 py-4 font-medium text-slate-950">
                    {row.hotelName}
                  </td>
                  <td className="px-6 py-4 text-right text-emerald-700">
                    {currencyFormatter.format(row.totalRevenue)}
                  </td>
                  <td className="px-6 py-4 text-right text-slate-600">
                    {row.checkInCount}
                  </td>
                  <td className="px-6 py-4 text-right text-slate-600">
                    {row.checkOutCount}
                  </td>
                  <td className="px-6 py-4 text-right text-slate-600">
                    {row.reservationCount}
                  </td>
                  <td className="px-6 py-4 text-right text-slate-600">
                    {currencyFormatter.format(row.depositBalance)}
                  </td>
                  <td className="px-6 py-4 text-right text-slate-600">
                    {row.roomCount}
                  </td>
                </tr>
              ))}
              {rows.length === 0 ? (
                <tr>
                  <td className="px-6 py-12 text-center text-slate-500" colSpan={7}>
                    暂无酒店报表数据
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

function normalizeDate(value?: string) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return undefined;
  }

  return value;
}

function toDateInput(date: Date) {
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return localDate.toISOString().slice(0, 10);
}
