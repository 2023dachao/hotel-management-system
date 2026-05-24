import {
  ArrowDownRight,
  ArrowUpRight,
  BedDouble,
  CalendarCheck,
  CalendarDays,
  CalendarPlus,
  DoorOpen,
  Hotel,
  ReceiptText,
  Sparkles
} from "lucide-react";
import { RoomStatus, RoomTypeStatus } from "@prisma/client";
import { requirePagePermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { getRoomStatusClassName, getRoomStatusLabel } from "@/lib/room-status";
import { toNumber } from "@/lib/room-type-api";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

type CountRow = {
  count: number;
};

type MoneyRow = {
  amount: unknown | null;
};

type RecentCheckInRow = {
  checkInId: string;
  checkInNo: string;
  roomNo: string;
  roomTypeName: string;
  guestName: string;
  checkInAt: Date;
  expectedCheckOutAt: Date;
  guestCount: number;
};

const dateTimeFormatter = new Intl.DateTimeFormat("zh-CN", {
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit"
});

const priceFormatter = new Intl.NumberFormat("zh-CN", {
  style: "currency",
  currency: "CNY"
});

export default async function DashboardPage() {
  const user = await requirePagePermission("dashboard.view");

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const todayEnd = new Date(todayStart);
  todayEnd.setDate(todayStart.getDate() + 1);

  const [
    vacantCleanCount,
    vacantDirtyCount,
    occupiedCount,
    inactiveRoomCount,
    activeRoomTypeCount,
    recentRooms,
    todayCheckInRows,
    todayCheckOutRows,
    todayReservationRows,
    pendingReservationRows,
    todayIncomeRows,
    recentCheckIns
  ] = await Promise.all([
    prisma.room.count({
      where: {
        hotelId: user.hotelId!,
        status: RoomStatus.VACANT_CLEAN
      }
    }),
    prisma.room.count({
      where: {
        hotelId: user.hotelId!,
        status: RoomStatus.VACANT_DIRTY
      }
    }),
    prisma.room.count({
      where: {
        hotelId: user.hotelId!,
        status: RoomStatus.OCCUPIED
      }
    }),
    prisma.room.count({
      where: {
        hotelId: user.hotelId!,
        status: RoomStatus.INACTIVE
      }
    }),
    prisma.roomType.count({
      where: {
        hotelId: user.hotelId!,
        status: RoomTypeStatus.ACTIVE
      }
    }),
    prisma.room.findMany({
      where: {
        hotelId: user.hotelId!
      },
      take: 6,
      orderBy: [
        {
          sortOrder: "asc"
        },
        {
          roomNo: "asc"
        }
      ],
      include: {
        roomType: true
      }
    }),
    prisma.$queryRaw<CountRow[]>`
      SELECT COUNT(*)::int AS "count"
      FROM check_ins
      WHERE check_in_at >= ${todayStart}
        AND check_in_at < ${todayEnd}
        AND hotel_id = ${user.hotelId!}::uuid
        AND status <> 'cancelled'
    `,
    prisma.$queryRaw<CountRow[]>`
      SELECT COUNT(*)::int AS "count"
      FROM check_outs
      WHERE actual_check_out_at >= ${todayStart}
        AND actual_check_out_at < ${todayEnd}
        AND hotel_id = ${user.hotelId!}::uuid
    `,
    prisma.$queryRaw<CountRow[]>`
      SELECT COUNT(*)::int AS "count"
      FROM reservations
      WHERE created_at >= ${todayStart}
        AND created_at < ${todayEnd}
        AND hotel_id = ${user.hotelId!}::uuid
    `,
    prisma.$queryRaw<CountRow[]>`
      SELECT COUNT(*)::int AS "count"
      FROM reservations
      WHERE hotel_id = ${user.hotelId!}::uuid
        AND status = 'pending'
    `,
    prisma.$queryRaw<MoneyRow[]>`
      SELECT COALESCE(SUM(income_amount), 0) AS "amount"
      FROM finance_transactions
      WHERE created_at >= ${todayStart}
        AND created_at < ${todayEnd}
        AND hotel_id = ${user.hotelId!}::uuid
        AND is_revenue = true
    `,
    prisma.$queryRaw<RecentCheckInRow[]>`
      SELECT
        ci.check_in_id AS "checkInId",
        ci.check_in_no AS "checkInNo",
        r.room_no AS "roomNo",
        rt.room_type_name AS "roomTypeName",
        g.guest_name AS "guestName",
        ci.check_in_at AS "checkInAt",
        ci.expected_check_out_at AS "expectedCheckOutAt",
        ci.guest_count AS "guestCount"
      FROM check_ins ci
      INNER JOIN rooms r ON r.room_id = ci.room_id
      INNER JOIN room_types rt ON rt.room_type_id = r.room_type_id
      INNER JOIN guests g ON g.guest_id = ci.guest_id
      WHERE ci.hotel_id = ${user.hotelId!}::uuid
        AND ci.status = 'active'
      ORDER BY ci.check_in_at DESC, ci.created_at DESC
      LIMIT 6
    `
  ]);

  const todayCheckInCount = todayCheckInRows[0]?.count ?? 0;
  const todayCheckOutCount = todayCheckOutRows[0]?.count ?? 0;
  const todayReservationCount = todayReservationRows[0]?.count ?? 0;
  const pendingReservationCount = pendingReservationRows[0]?.count ?? 0;
  const todayIncome = toNumber(todayIncomeRows[0]?.amount) ?? 0;
  const availableRoomCount = vacantCleanCount + vacantDirtyCount;
  const operationalRoomCount = availableRoomCount + occupiedCount;
  const occupancyRate =
    operationalRoomCount > 0
      ? Math.round((occupiedCount / operationalRoomCount) * 100)
      : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <p className="text-sm font-medium text-primary">仪表盘</p>
          <h1 className="mt-2 text-2xl font-semibold tracking-normal text-slate-950">
            今日经营概览
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            展示单酒店当天关键经营指标、房间状态和近期入住动态。
          </p>
        </div>
        <div className="rounded-md border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600 shadow-sm">
          入住、预订和退房数据已接入，收入按财务流水净额统计。
        </div>
      </div>

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-7">
        <MetricCard
          title="今日入住数"
          value={todayCheckInCount.toString()}
          helper="按入住时间统计"
          icon={<CalendarCheck className="h-5 w-5" aria-hidden="true" />}
        />
        <MetricCard
          title="今日预订数"
          value={todayReservationCount.toString()}
          helper="按创建时间统计"
          icon={<CalendarPlus className="h-5 w-5" aria-hidden="true" />}
        />
        <MetricCard
          title="待入住预订"
          value={pendingReservationCount.toString()}
          helper="状态为待入住"
          icon={<CalendarDays className="h-5 w-5" aria-hidden="true" />}
        />
        <MetricCard
          title="今日退房数"
          value={todayCheckOutCount.toString()}
          helper="按实际退房时间统计"
          icon={<ArrowDownRight className="h-5 w-5" aria-hidden="true" />}
        />
        <MetricCard
          title="当前空房数"
          value={availableRoomCount.toString()}
          helper={`空净 ${vacantCleanCount} 间，空脏 ${vacantDirtyCount} 间`}
          icon={<DoorOpen className="h-5 w-5" aria-hidden="true" />}
        />
        <MetricCard
          title="当前入住率"
          value={`${occupancyRate}%`}
          helper={`入住中 ${occupiedCount} 间，可运营 ${operationalRoomCount} 间`}
          icon={<Hotel className="h-5 w-5" aria-hidden="true" />}
        />
        <MetricCard
          title="今日收入"
          value={priceFormatter.format(todayIncome)}
          helper="按财务流水收入减支出统计"
          icon={<ReceiptText className="h-5 w-5" aria-hidden="true" />}
        />
      </section>

      <section className="grid gap-6 xl:grid-cols-[1fr_380px]">
        <div className="rounded-lg border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
            <div>
              <h2 className="text-base font-semibold tracking-normal text-slate-950">
                最近入住记录
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                显示当前在住客单，按入住时间倒序排列。
              </p>
            </div>
            <ArrowUpRight className="h-5 w-5 text-slate-400" aria-hidden="true" />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-6 py-3 font-medium">房间</th>
                  <th className="px-6 py-3 font-medium">客户</th>
                  <th className="px-6 py-3 font-medium">入住时间</th>
                  <th className="px-6 py-3 font-medium">预计退房</th>
                  <th className="px-6 py-3 font-medium">人数</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {recentCheckIns.map((checkIn) => (
                  <tr key={checkIn.checkInId} className="bg-white">
                    <td className="px-6 py-4 text-slate-600">
                      <div className="font-medium text-slate-950">{checkIn.roomNo}</div>
                      <div className="mt-1 text-xs text-slate-500">
                        {checkIn.roomTypeName}
                      </div>
                    </td>
                    <td className="px-6 py-4 text-slate-600">{checkIn.guestName}</td>
                    <td className="px-6 py-4 text-slate-600">
                      {formatDateTime(checkIn.checkInAt)}
                    </td>
                    <td className="px-6 py-4 text-slate-600">
                      {formatDateTime(checkIn.expectedCheckOutAt)}
                    </td>
                    <td className="px-6 py-4 text-slate-600">
                      {checkIn.guestCount} 人
                    </td>
                  </tr>
                ))}
                {recentCheckIns.length === 0 ? (
                  <tr>
                    <td className="px-6 py-12 text-center text-slate-500" colSpan={5}>
                      <BedDouble
                        className="mx-auto h-10 w-10 text-slate-300"
                        aria-hidden="true"
                      />
                      <p className="mt-3 text-sm">暂无入住记录</p>
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>

        <div className="space-y-6">
          <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-md bg-blue-50 text-blue-700">
                <Sparkles className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-base font-semibold tracking-normal text-slate-950">
                  房间状态概览
                </h2>
                <p className="text-sm text-slate-500">基于当前 rooms 表实时统计</p>
              </div>
            </div>

            <div className="mt-5 space-y-4">
              <StatusRow label="空净" value={vacantCleanCount} total={Math.max(operationalRoomCount, 1)} color="bg-emerald-500" />
              <StatusRow label="空脏" value={vacantDirtyCount} total={Math.max(operationalRoomCount, 1)} color="bg-amber-500" />
              <StatusRow label="入住中" value={occupiedCount} total={Math.max(operationalRoomCount, 1)} color="bg-blue-500" />
              <StatusRow label="停用" value={inactiveRoomCount} total={Math.max(operationalRoomCount + inactiveRoomCount, 1)} color="bg-slate-400" />
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-base font-semibold tracking-normal text-slate-950">
              基础资料
            </h2>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <InfoTile label="启用房型" value={activeRoomTypeCount} />
              <InfoTile label="可运营房间" value={operationalRoomCount} />
            </div>
          </div>
        </div>
      </section>

      <section className="rounded-lg border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-6 py-4">
          <h2 className="text-base font-semibold tracking-normal text-slate-950">
            房间快速查看
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            展示当前系统内前 6 个房间。
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-6 py-3 font-medium">房号</th>
                <th className="px-6 py-3 font-medium">房型</th>
                <th className="px-6 py-3 font-medium">楼层</th>
                <th className="px-6 py-3 font-medium">状态</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {recentRooms.map((room) => (
                <tr key={room.roomId} className="bg-white">
                  <td className="px-6 py-4 font-medium text-slate-950">{room.roomNo}</td>
                  <td className="px-6 py-4 text-slate-600">{room.roomType.roomTypeName}</td>
                  <td className="px-6 py-4 text-slate-600">{room.floor ?? "-"}</td>
                  <td className="px-6 py-4">
                    <StatusBadge status={room.status} />
                  </td>
                </tr>
              ))}
              {recentRooms.length === 0 ? (
                <tr>
                  <td className="px-6 py-8 text-center text-slate-500" colSpan={4}>
                    暂无房间数据，请先维护房型和房间。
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

function MetricCard({
  title,
  value,
  helper,
  icon
}: {
  title: string;
  value: string;
  helper: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-slate-500">{title}</p>
        <div className="flex h-9 w-9 items-center justify-center rounded-md bg-slate-100 text-slate-700">
          {icon}
        </div>
      </div>
      <p className="mt-4 text-2xl font-semibold tracking-normal text-slate-950">{value}</p>
      <p className="mt-2 text-xs text-slate-500">{helper}</p>
    </div>
  );
}

function StatusRow({
  label,
  value,
  total,
  color
}: {
  label: string;
  value: number;
  total: number;
  color: string;
}) {
  const percent = Math.round((value / total) * 100);

  return (
    <div>
      <div className="mb-2 flex items-center justify-between text-sm">
        <span className="font-medium text-slate-700">{label}</span>
        <span className="text-slate-500">{value} 间</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-slate-100">
        <div className={`h-full ${color}`} style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

function InfoTile({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-md border border-slate-200 bg-slate-50 px-4 py-3">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="mt-1 text-xl font-semibold text-slate-950">{value}</p>
    </div>
  );
}

function StatusBadge({ status }: { status: RoomStatus }) {
  return (
    <span
      className={cn(
        "inline-flex rounded-md px-2 py-1 text-xs font-medium ring-1 ring-inset",
        getRoomStatusClassName(status)
      )}
    >
      {getRoomStatusLabel(status)}
    </span>
  );
}

function formatDateTime(value: Date) {
  return dateTimeFormatter.format(value);
}
