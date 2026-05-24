import Link from "next/link";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import {
  CalendarDays,
  ChevronLeft,
  ClipboardCheck,
  UserRound,
  WalletCards
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  serializeGuest,
  serializeGuestCheckInHistory,
  serializeGuestReservationHistory
} from "@/lib/guest-api";
import {
  getGuestDetail,
  listGuestCheckInHistory,
  listGuestReservationHistory
} from "@/lib/guest-queries";
import { requirePagePermission } from "@/lib/permissions";

type GuestDetailPageProps = {
  params: {
    id: string;
  };
};

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const genderLabels: Record<string, string> = {
  MALE: "男",
  FEMALE: "女",
  OTHER: "其他"
};

const memberLevelLabels: Record<string, string> = {
  REGULAR: "普通会员",
  SILVER: "银卡会员",
  GOLD: "金卡会员",
  PLATINUM: "铂金会员"
};

const sourceLabels: Record<string, string> = {
  WALK_IN: "散客",
  PHONE: "电话",
  WECHAT: "微信",
  MEITUAN: "美团",
  CTRIP: "携程",
  DOUYIN: "抖音",
  OTHER: "其他"
};

const checkInStatusLabels: Record<string, string> = {
  ACTIVE: "入住中",
  CHECKED_OUT: "已退房",
  CANCELLED: "已取消"
};

const reservationStatusLabels: Record<string, string> = {
  PENDING: "待入住",
  CHECKED_IN: "已入住",
  CANCELLED: "已取消",
  NO_SHOW: "未到店"
};

export default async function GuestDetailPage({ params }: GuestDetailPageProps) {
  const user = await requirePagePermission("guests.view");

  if (!uuidPattern.test(params.id)) {
    notFound();
  }

  const [guestRow, checkInRows, reservationRows] = await Promise.all([
    getGuestDetail(params.id, user.hotelId!),
    listGuestCheckInHistory(params.id, user.hotelId!),
    listGuestReservationHistory(params.id, user.hotelId!)
  ]);

  if (!guestRow) {
    notFound();
  }

  const guest = serializeGuest(guestRow);
  const checkIns = checkInRows.map(serializeGuestCheckInHistory);
  const reservations = reservationRows.map(serializeGuestReservationHistory);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
        <div>
          <Button asChild variant="ghost" className="-ml-3 mb-3 gap-2">
            <Link href="/guests">
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              返回客户列表
            </Link>
          </Button>
          <p className="text-sm font-medium text-primary">客户详情</p>
          <h1 className="mt-2 text-2xl font-semibold tracking-normal text-slate-950">
            {guest.guestName}
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            查看客户资料、历史入住记录、历史预订记录和消费汇总。
          </p>
        </div>
      </div>

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          icon={UserRound}
          label="会员等级"
          value={memberLevelLabels[guest.memberLevel] ?? guest.memberLevel}
        />
        <MetricCard
          icon={ClipboardCheck}
          label="入住次数"
          value={guest.checkInCount.toString()}
        />
        <MetricCard
          icon={CalendarDays}
          label="预订次数"
          value={guest.reservationCount.toString()}
        />
        <MetricCard
          icon={WalletCards}
          label="消费金额"
          value={formatCurrency(guest.totalConsumption)}
        />
      </section>

      <section className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-base font-semibold tracking-normal text-slate-950">
          基础信息
        </h2>
        <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          <InfoItem label="客户姓名" value={guest.guestName} />
          <InfoItem label="手机号" value={guest.phone || "-"} />
          <InfoItem label="身份证号" value={guest.idCardNo || "-"} />
          <InfoItem label="性别" value={genderLabels[guest.gender] ?? guest.gender} />
          <InfoItem
            label="客户来源"
            value={sourceLabels[guest.source] ?? guest.source}
          />
          <InfoItem
            label="最近入住时间"
            value={formatDateTime(guest.lastCheckInAt)}
          />
          <div className="md:col-span-2 xl:col-span-3">
            <InfoItem label="备注" value={guest.remark || "-"} />
          </div>
        </div>
      </section>

      <HistorySection
        title="历史入住记录"
        emptyText="暂无入住记录"
        columns={["入住单号", "房间", "入住时间", "预计退房", "状态", "房费", "实收"]}
      >
        {checkIns.map((item) => (
          <tr key={item.checkInId} className="bg-white">
            <td className="px-6 py-4 font-medium text-slate-950">{item.checkInNo}</td>
            <td className="px-6 py-4 text-slate-600">
              {item.roomNo} / {item.roomTypeName}
            </td>
            <td className="px-6 py-4 text-slate-600">
              {formatDateTime(item.checkInAt)}
            </td>
            <td className="px-6 py-4 text-slate-600">
              {formatDateTime(item.expectedCheckOutAt)}
            </td>
            <td className="px-6 py-4 text-slate-600">
              {checkInStatusLabels[item.status] ?? item.status}
            </td>
            <td className="px-6 py-4 text-slate-600">
              {formatCurrency(item.roomFeeAmount)}
            </td>
            <td className="px-6 py-4 text-slate-600">
              {formatCurrency(item.paidAmount)}
            </td>
          </tr>
        ))}
      </HistorySection>

      <HistorySection
        title="历史预订记录"
        emptyText="暂无预订记录"
        columns={["预订单号", "房型/房间", "入住日期", "退房日期", "来源", "状态", "预付"]}
      >
        {reservations.map((item) => (
          <tr key={item.reservationId} className="bg-white">
            <td className="px-6 py-4 font-medium text-slate-950">
              {item.reservationNo}
            </td>
            <td className="px-6 py-4 text-slate-600">
              {item.roomTypeName}
              {item.roomNo ? ` / ${item.roomNo}` : ""}
            </td>
            <td className="px-6 py-4 text-slate-600">
              {formatDate(item.expectedCheckInDate)}
            </td>
            <td className="px-6 py-4 text-slate-600">
              {formatDate(item.expectedCheckOutDate)}
            </td>
            <td className="px-6 py-4 text-slate-600">
              {sourceLabels[item.source] ?? item.source}
            </td>
            <td className="px-6 py-4 text-slate-600">
              {reservationStatusLabels[item.status] ?? item.status}
            </td>
            <td className="px-6 py-4 text-slate-600">
              {formatCurrency(item.prepaidAmount)}
            </td>
          </tr>
        ))}
      </HistorySection>
    </div>
  );
}

function MetricCard({
  icon: Icon,
  label,
  value
}: {
  icon: typeof UserRound;
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-slate-500">{label}</p>
        <Icon className="h-5 w-5 text-primary" aria-hidden="true" />
      </div>
      <p className="mt-4 text-2xl font-semibold tracking-normal text-slate-950">
        {value}
      </p>
    </div>
  );
}

function InfoItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-slate-200 bg-slate-50 px-4 py-3">
      <p className="text-xs font-medium uppercase text-slate-500">{label}</p>
      <p className="mt-2 text-sm font-medium text-slate-900">{value}</p>
    </div>
  );
}

function HistorySection({
  title,
  emptyText,
  columns,
  children
}: {
  title: string;
  emptyText: string;
  columns: string[];
  children: ReactNode;
}) {
  const hasRows = Array.isArray(children) ? children.length > 0 : Boolean(children);

  return (
    <section className="rounded-lg border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-200 px-6 py-4">
        <h2 className="text-base font-semibold tracking-normal text-slate-950">
          {title}
        </h2>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px] text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              {columns.map((column) => (
                <th key={column} className="px-6 py-3 font-medium">
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {hasRows ? (
              children
            ) : (
              <tr>
                <td
                  className="px-6 py-10 text-center text-slate-500"
                  colSpan={columns.length}
                >
                  {emptyText}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function formatCurrency(value: number) {
  return new Intl.NumberFormat("zh-CN", {
    style: "currency",
    currency: "CNY",
    maximumFractionDigits: 2
  }).format(value);
}

function formatDateTime(value: string | null) {
  if (!value) {
    return "-";
  }

  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(value));
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date(value));
}
