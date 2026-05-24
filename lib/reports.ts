import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { toNumber } from "@/lib/room-type-api";
import type {
  ReportPaymentMethod,
  ReportQuery,
  ReportStatus,
  ReportType
} from "@/lib/validations/report";

export type ReportColumn = {
  key: string;
  label: string;
  type?: "text" | "number" | "currency" | "percent" | "datetime" | "date";
};

export type ReportRow = Record<string, string | number | boolean | null>;

export type ReportSummary = {
  totalRevenue: number;
  checkInCount: number;
  checkOutCount: number;
  reservationCount: number;
  occupancyRate: number;
  depositBalance: number;
  refundAmount: number;
  supplementAmount: number;
};

export type ReportResult = {
  reportType: ReportType;
  title: string;
  summary: ReportSummary;
  columns: ReportColumn[];
  rows: ReportRow[];
  filters: NormalizedReportFilters;
};

type ReportTableResult = {
  columns: ReportColumn[];
  rows: ReportRow[];
};

export type NormalizedReportFilters = {
  reportType: ReportType;
  startDate: string;
  endDate: string;
  roomTypeId?: string;
  paymentMethod?: ReportPaymentMethod;
  status?: ReportStatus;
};

type MoneyRow = {
  amount: unknown | null;
};

type CountRow = {
  count: number;
};

const reportConfig: Record<
  ReportType,
  {
    title: string;
    permission: "reports.management" | "reports.operation" | "reports.finance";
  }
> = {
  daily: {
    title: "今日经营日报",
    permission: "reports.management"
  },
  monthly: {
    title: "月度经营报表",
    permission: "reports.management"
  },
  check_ins: {
    title: "入住记录报表",
    permission: "reports.operation"
  },
  check_outs: {
    title: "退房记录报表",
    permission: "reports.operation"
  },
  reservations: {
    title: "预订记录报表",
    permission: "reports.operation"
  },
  finance: {
    title: "财务流水报表",
    permission: "reports.finance"
  },
  deposit: {
    title: "押金流水报表",
    permission: "reports.finance"
  },
  customer_consumption: {
    title: "客户消费报表",
    permission: "reports.management"
  },
  occupancy: {
    title: "房间入住率报表",
    permission: "reports.management"
  }
};

const paymentMethodToDb: Record<ReportPaymentMethod, string> = {
  CASH: "cash",
  WECHAT: "wechat",
  ALIPAY: "alipay",
  BANK_CARD: "bank_card",
  OTHER: "other"
};

const paymentMethodLabels: Record<string, string> = {
  cash: "现金",
  wechat: "微信",
  alipay: "支付宝",
  bank_card: "银行卡",
  other: "其他",
  CASH: "现金",
  WECHAT: "微信",
  ALIPAY: "支付宝",
  BANK_CARD: "银行卡",
  OTHER: "其他"
};

const statusToDb: Record<ReportStatus, string> = {
  ACTIVE: "active",
  CHECKED_OUT: "checked_out",
  CANCELLED: "cancelled",
  PENDING: "pending",
  CHECKED_IN: "checked_in",
  NO_SHOW: "no_show"
};

const statusLabels: Record<string, string> = {
  active: "入住中",
  checked_out: "已退房",
  cancelled: "已取消",
  pending: "待入住",
  checked_in: "已入住",
  no_show: "未到店",
  ACTIVE: "入住中",
  CHECKED_OUT: "已退房",
  CANCELLED: "已取消",
  PENDING: "待入住",
  CHECKED_IN: "已入住",
  NO_SHOW: "未到店"
};

const businessTypeLabels: Record<string, string> = {
  check_in_deposit: "入住押金",
  check_out_settlement: "退房结算",
  reservation_prepay: "预订预付款",
  refund: "退款",
  supplement: "补收金额",
  room_fee_income: "房费收入",
  deposit_collected: "押金收取",
  deposit_refunded: "押金退还",
  deposit_deduction: "押金扣款",
  damage_compensation: "损坏赔偿",
  extra_consumption: "额外消费"
};

export const reportTypeOptions = Object.entries(reportConfig).map(
  ([value, config]) => ({
    value: value as ReportType,
    label: config.title,
    permission: config.permission
  })
);

export function canAccessReportType(
  permissions: string[],
  reportType: ReportType
) {
  const permissionSet = new Set(permissions);
  return (
    permissionSet.has("reports.view") &&
    permissionSet.has(reportConfig[reportType].permission)
  );
}

export function getAllowedReportTypes(permissions: string[]) {
  return reportTypeOptions.filter((item) =>
    canAccessReportType(permissions, item.value)
  );
}

export function normalizeReportFilters(query: ReportQuery): NormalizedReportFilters {
  const today = new Date();
  const reportType = query.reportType;
  const defaultStart =
    reportType === "daily"
      ? toDateInput(today)
      : toDateInput(new Date(today.getFullYear(), today.getMonth(), 1));
  const defaultEnd = toDateInput(today);

  const startDate = normalizeDateInput(query.startDate) ?? defaultStart;
  const endDate = normalizeDateInput(query.endDate) ?? defaultEnd;

  return {
    reportType,
    startDate,
    endDate: endDate < startDate ? startDate : endDate,
    roomTypeId: query.roomTypeId || undefined,
    paymentMethod: query.paymentMethod || undefined,
    status: query.status || undefined
  };
}

export async function getReportData(
  hotelId: string,
  filters: NormalizedReportFilters
): Promise<ReportResult> {
  const [summary, data] = await Promise.all([
    getReportSummary(hotelId, filters),
    getReportTable(hotelId, filters)
  ]);

  return {
    reportType: filters.reportType,
    title: reportConfig[filters.reportType].title,
    summary,
    columns: data.columns,
    rows: data.rows,
    filters
  };
}

export async function getRoomTypeOptions(hotelId: string) {
  return prisma.roomType.findMany({
    where: {
      hotelId
    },
    orderBy: [
      {
        sortOrder: "asc"
      },
      {
        roomTypeName: "asc"
      }
    ],
    select: {
      roomTypeId: true,
      roomTypeName: true
    }
  });
}

export async function getPlatformHotelReportOverview(
  startDate?: string,
  endDate?: string
) {
  const start = toStartOfDay(startDate ?? toDateInput(new Date()));
  const end = toNextDay(endDate ?? toDateInput(new Date()));

  type Row = {
    hotelId: string;
    hotelName: string;
    checkInCount: number;
    checkOutCount: number;
    reservationCount: number;
    totalRevenue: unknown;
    depositBalance: unknown;
    roomCount: number;
  };

  const rows = await prisma.$queryRaw<Row[]>`
    SELECT
      h.hotel_id AS "hotelId",
      h.name AS "hotelName",
      COALESCE(ci.count, 0)::int AS "checkInCount",
      COALESCE(co.count, 0)::int AS "checkOutCount",
      COALESCE(rs.count, 0)::int AS "reservationCount",
      COALESCE(ft.total_revenue, 0) AS "totalRevenue",
      COALESCE(ad.deposit_balance, 0) AS "depositBalance",
      COALESCE(rc.room_count, 0)::int AS "roomCount"
    FROM hotels h
    LEFT JOIN (
      SELECT hotel_id, COUNT(*)::int AS count
      FROM check_ins
      WHERE check_in_at >= ${start} AND check_in_at < ${end}
      GROUP BY hotel_id
    ) ci ON ci.hotel_id = h.hotel_id
    LEFT JOIN (
      SELECT hotel_id, COUNT(*)::int AS count
      FROM check_outs
      WHERE actual_check_out_at >= ${start} AND actual_check_out_at < ${end}
      GROUP BY hotel_id
    ) co ON co.hotel_id = h.hotel_id
    LEFT JOIN (
      SELECT hotel_id, COUNT(*)::int AS count
      FROM reservations
      WHERE created_at >= ${start} AND created_at < ${end}
      GROUP BY hotel_id
    ) rs ON rs.hotel_id = h.hotel_id
    LEFT JOIN (
      SELECT hotel_id, SUM(income_amount) AS total_revenue
      FROM finance_transactions
      WHERE created_at >= ${start}
        AND created_at < ${end}
        AND is_revenue = true
      GROUP BY hotel_id
    ) ft ON ft.hotel_id = h.hotel_id
    LEFT JOIN (
      SELECT hotel_id, SUM(deposit_amount) AS deposit_balance
      FROM check_ins
      WHERE status = 'active'
      GROUP BY hotel_id
    ) ad ON ad.hotel_id = h.hotel_id
    LEFT JOIN (
      SELECT hotel_id, COUNT(*)::int AS room_count
      FROM rooms
      GROUP BY hotel_id
    ) rc ON rc.hotel_id = h.hotel_id
    ORDER BY h.created_at DESC
  `;

  return rows.map((row) => ({
    ...row,
    totalRevenue: moneyValue(row.totalRevenue),
    depositBalance: moneyValue(row.depositBalance)
  }));
}

async function getReportSummary(
  hotelId: string,
  filters: NormalizedReportFilters
): Promise<ReportSummary> {
  const start = toStartOfDay(filters.startDate);
  const end = toNextDay(filters.endDate);
  const [
    totalRevenue,
    refundAmount,
    supplementAmount,
    depositBalance,
    checkInCount,
    checkOutCount,
    reservationCount,
    roomCount,
    occupiedRoomCount
  ] = await Promise.all([
    sumFinanceAmount(hotelId, filters, "revenue"),
    sumFinanceAmount(hotelId, filters, "refund"),
    sumFinanceAmount(hotelId, filters, "supplement"),
    sumDepositBalance(hotelId, filters),
    countCheckIns(hotelId, filters),
    countCheckOuts(hotelId, filters),
    countReservations(hotelId, filters),
    countRooms(hotelId, filters),
    prisma.$queryRaw<CountRow[]>`
      SELECT COUNT(DISTINCT ci.room_id)::int AS "count"
      FROM check_ins ci
      INNER JOIN rooms r ON r.room_id = ci.room_id
      WHERE ci.hotel_id = ${hotelId}::uuid
        AND ci.status <> 'cancelled'
        AND ci.check_in_at < ${end}
        AND ci.expected_check_out_at >= ${start}
        ${roomTypeSql("r", filters)}
    `
  ]);

  const totalRooms = roomCount[0]?.count ?? 0;
  const occupiedRooms = occupiedRoomCount[0]?.count ?? 0;

  return {
    totalRevenue: money(totalRevenue),
    checkInCount: checkInCount[0]?.count ?? 0,
    checkOutCount: checkOutCount[0]?.count ?? 0,
    reservationCount: reservationCount[0]?.count ?? 0,
    occupancyRate:
      totalRooms > 0 ? Number(((occupiedRooms / totalRooms) * 100).toFixed(2)) : 0,
    depositBalance: money(depositBalance),
    refundAmount: money(refundAmount),
    supplementAmount: money(supplementAmount)
  };
}

async function getReportTable(
  hotelId: string,
  filters: NormalizedReportFilters
): Promise<ReportTableResult> {
  switch (filters.reportType) {
    case "daily":
    case "monthly":
      return getOperatingRows(hotelId, filters);
    case "check_ins":
      return getCheckInRows(hotelId, filters);
    case "check_outs":
      return getCheckOutRows(hotelId, filters);
    case "reservations":
      return getReservationRows(hotelId, filters);
    case "finance":
      return getFinanceRows(hotelId, filters);
    case "deposit":
      return getDepositRows(hotelId, filters);
    case "customer_consumption":
      return getCustomerConsumptionRows(hotelId, filters);
    case "occupancy":
      return getOccupancyRows(hotelId, filters);
  }
}

async function getOperatingRows(
  hotelId: string,
  filters: NormalizedReportFilters
): Promise<ReportTableResult> {
  const start = toStartOfDay(filters.startDate);
  const end = toNextDay(filters.endDate);

  type Row = {
    reportDate: string;
    revenue: unknown;
    checkInCount: number;
    checkOutCount: number;
    reservationCount: number;
    depositCollected: unknown;
    depositRefunded: unknown;
    refundAmount: unknown;
    supplementAmount: unknown;
  };

  const rows = await prisma.$queryRaw<Row[]>`
    WITH dates AS (
      SELECT generate_series(${start}::date, (${end}::date - interval '1 day')::date, interval '1 day')::date AS day
    ),
    revenue AS (
      SELECT ft.created_at::date AS day, SUM(ft.income_amount) AS amount
      FROM finance_transactions ft
      LEFT JOIN rooms r ON r.room_id = ft.room_id
      WHERE ft.hotel_id = ${hotelId}::uuid
        AND ft.created_at >= ${start}
        AND ft.created_at < ${end}
        AND ft.is_revenue = true
        ${paymentSql("ft", filters)}
        ${roomTypeSql("r", filters)}
      GROUP BY ft.created_at::date
    ),
    deposits_in AS (
      SELECT ft.created_at::date AS day, SUM(ft.income_amount) AS amount
      FROM finance_transactions ft
      LEFT JOIN rooms r ON r.room_id = ft.room_id
      WHERE ft.hotel_id = ${hotelId}::uuid
        AND ft.created_at >= ${start}
        AND ft.created_at < ${end}
        AND ft.business_type IN ('check_in_deposit', 'deposit_collected')
        ${paymentSql("ft", filters)}
        ${roomTypeSql("r", filters)}
      GROUP BY ft.created_at::date
    ),
    deposits_out AS (
      SELECT ft.created_at::date AS day, SUM(ft.expense_amount) AS amount
      FROM finance_transactions ft
      LEFT JOIN rooms r ON r.room_id = ft.room_id
      WHERE ft.hotel_id = ${hotelId}::uuid
        AND ft.created_at >= ${start}
        AND ft.created_at < ${end}
        AND ft.business_type IN ('deposit_refunded', 'refund')
        ${paymentSql("ft", filters)}
        ${roomTypeSql("r", filters)}
      GROUP BY ft.created_at::date
    ),
    refunds AS (
      SELECT ft.created_at::date AS day, SUM(ft.expense_amount) AS amount
      FROM finance_transactions ft
      LEFT JOIN rooms r ON r.room_id = ft.room_id
      WHERE ft.hotel_id = ${hotelId}::uuid
        AND ft.created_at >= ${start}
        AND ft.created_at < ${end}
        AND ft.business_type IN ('deposit_refunded', 'refund')
        ${paymentSql("ft", filters)}
        ${roomTypeSql("r", filters)}
      GROUP BY ft.created_at::date
    ),
    supplements AS (
      SELECT ft.created_at::date AS day, SUM(ft.income_amount) AS amount
      FROM finance_transactions ft
      LEFT JOIN rooms r ON r.room_id = ft.room_id
      WHERE ft.hotel_id = ${hotelId}::uuid
        AND ft.created_at >= ${start}
        AND ft.created_at < ${end}
        AND ft.business_type = 'supplement'
        ${paymentSql("ft", filters)}
        ${roomTypeSql("r", filters)}
      GROUP BY ft.created_at::date
    ),
    checkins AS (
      SELECT ci.check_in_at::date AS day, COUNT(*)::int AS count
      FROM check_ins ci
      INNER JOIN rooms r ON r.room_id = ci.room_id
      WHERE ci.hotel_id = ${hotelId}::uuid
        AND ci.check_in_at >= ${start}
        AND ci.check_in_at < ${end}
        ${roomTypeSql("r", filters)}
        ${checkInStatusSql("ci", filters)}
        ${checkInPaymentSql("ci", filters)}
      GROUP BY ci.check_in_at::date
    ),
    checkouts AS (
      SELECT co.actual_check_out_at::date AS day, COUNT(*)::int AS count
      FROM check_outs co
      INNER JOIN rooms r ON r.room_id = co.room_id
      WHERE co.hotel_id = ${hotelId}::uuid
        AND co.actual_check_out_at >= ${start}
        AND co.actual_check_out_at < ${end}
        ${roomTypeSql("r", filters)}
        ${checkOutStatusSql(filters)}
        ${checkOutPaymentSql("co", filters)}
      GROUP BY co.actual_check_out_at::date
    ),
    reservations_count AS (
      SELECT rs.created_at::date AS day, COUNT(*)::int AS count
      FROM reservations rs
      WHERE rs.hotel_id = ${hotelId}::uuid
        AND rs.created_at >= ${start}
        AND rs.created_at < ${end}
        ${reservationRoomTypeSql("rs", filters)}
        ${reservationStatusSql("rs", filters)}
        ${reservationPaymentSql("rs", filters)}
      GROUP BY rs.created_at::date
    )
    SELECT
      to_char(d.day, 'YYYY-MM-DD') AS "reportDate",
      COALESCE(revenue.amount, 0) AS "revenue",
      COALESCE(checkins.count, 0)::int AS "checkInCount",
      COALESCE(checkouts.count, 0)::int AS "checkOutCount",
      COALESCE(reservations_count.count, 0)::int AS "reservationCount",
      COALESCE(deposits_in.amount, 0) AS "depositCollected",
      COALESCE(deposits_out.amount, 0) AS "depositRefunded",
      COALESCE(refunds.amount, 0) AS "refundAmount",
      COALESCE(supplements.amount, 0) AS "supplementAmount"
    FROM dates d
    LEFT JOIN revenue ON revenue.day = d.day
    LEFT JOIN deposits_in ON deposits_in.day = d.day
    LEFT JOIN deposits_out ON deposits_out.day = d.day
    LEFT JOIN refunds ON refunds.day = d.day
    LEFT JOIN supplements ON supplements.day = d.day
    LEFT JOIN checkins ON checkins.day = d.day
    LEFT JOIN checkouts ON checkouts.day = d.day
    LEFT JOIN reservations_count ON reservations_count.day = d.day
    ORDER BY d.day ASC
  `;

  return {
    columns: [
      { key: "reportDate", label: "日期", type: "date" },
      { key: "revenue", label: "营业收入", type: "currency" },
      { key: "checkInCount", label: "入住数", type: "number" },
      { key: "checkOutCount", label: "退房数", type: "number" },
      { key: "reservationCount", label: "预订数", type: "number" },
      { key: "depositCollected", label: "押金收取", type: "currency" },
      { key: "depositRefunded", label: "押金退还", type: "currency" },
      { key: "refundAmount", label: "退款金额", type: "currency" },
      { key: "supplementAmount", label: "补收金额", type: "currency" }
    ],
    rows: rows.map((row) => ({
      reportDate: row.reportDate,
      revenue: moneyValue(row.revenue),
      checkInCount: row.checkInCount,
      checkOutCount: row.checkOutCount,
      reservationCount: row.reservationCount,
      depositCollected: moneyValue(row.depositCollected),
      depositRefunded: moneyValue(row.depositRefunded),
      refundAmount: moneyValue(row.refundAmount),
      supplementAmount: moneyValue(row.supplementAmount)
    }))
  };
}

async function getCheckInRows(
  hotelId: string,
  filters: NormalizedReportFilters
): Promise<ReportTableResult> {
  const start = toStartOfDay(filters.startDate);
  const end = toNextDay(filters.endDate);

  type Row = {
    checkInNo: string;
    roomNo: string;
    roomTypeName: string;
    guestName: string;
    phone: string | null;
    checkInAt: Date;
    expectedCheckOutAt: Date;
    stayDays: number;
    depositAmount: unknown;
    roomFeeAmount: unknown;
    guestCount: number;
    status: string;
  };

  const rows = await prisma.$queryRaw<Row[]>`
    SELECT
      ci.check_in_no AS "checkInNo",
      r.room_no AS "roomNo",
      rt.room_type_name AS "roomTypeName",
      g.guest_name AS "guestName",
      g.phone AS "phone",
      ci.check_in_at AS "checkInAt",
      ci.expected_check_out_at AS "expectedCheckOutAt",
      ci.stay_days AS "stayDays",
      ci.deposit_amount AS "depositAmount",
      ci.room_fee_amount AS "roomFeeAmount",
      ci.guest_count AS "guestCount",
      ci.status::text AS "status"
    FROM check_ins ci
    INNER JOIN rooms r ON r.room_id = ci.room_id
    INNER JOIN room_types rt ON rt.room_type_id = r.room_type_id
    INNER JOIN guests g ON g.guest_id = ci.guest_id
    WHERE ci.hotel_id = ${hotelId}::uuid
      AND ci.check_in_at >= ${start}
      AND ci.check_in_at < ${end}
      ${roomTypeSql("r", filters)}
      ${checkInStatusSql("ci", filters)}
      ${checkInPaymentSql("ci", filters)}
    ORDER BY ci.check_in_at DESC
    LIMIT 1000
  `;

  return {
    columns: [
      { key: "checkInNo", label: "入住单号" },
      { key: "roomNo", label: "房间号" },
      { key: "roomTypeName", label: "房型" },
      { key: "guestName", label: "客户姓名" },
      { key: "phone", label: "手机号" },
      { key: "checkInAt", label: "入住时间", type: "datetime" },
      { key: "expectedCheckOutAt", label: "预计退房时间", type: "datetime" },
      { key: "stayDays", label: "入住天数", type: "number" },
      { key: "depositAmount", label: "押金", type: "currency" },
      { key: "roomFeeAmount", label: "房费", type: "currency" },
      { key: "guestCount", label: "入住人数", type: "number" },
      { key: "status", label: "状态" }
    ],
    rows: rows.map((row) => ({
      ...row,
      checkInAt: formatDateTime(row.checkInAt),
      expectedCheckOutAt: formatDateTime(row.expectedCheckOutAt),
      depositAmount: moneyValue(row.depositAmount),
      roomFeeAmount: moneyValue(row.roomFeeAmount),
      status: statusLabels[row.status] ?? row.status
    }))
  };
}

async function getCheckOutRows(
  hotelId: string,
  filters: NormalizedReportFilters
): Promise<ReportTableResult> {
  const start = toStartOfDay(filters.startDate);
  const end = toNextDay(filters.endDate);

  type Row = {
    checkOutNo: string;
    roomNo: string;
    roomTypeName: string;
    guestName: string;
    phone: string | null;
    actualCheckOutAt: Date;
    stayDays: number;
    paidAmount: unknown;
    depositRefundAmount: unknown;
    supplementAmount: unknown;
    deductionAmount: unknown;
    remark: string | null;
  };

  const rows = await prisma.$queryRaw<Row[]>`
    SELECT
      co.check_out_no AS "checkOutNo",
      r.room_no AS "roomNo",
      rt.room_type_name AS "roomTypeName",
      g.guest_name AS "guestName",
      g.phone AS "phone",
      co.actual_check_out_at AS "actualCheckOutAt",
      ci.stay_days AS "stayDays",
      co.paid_amount AS "paidAmount",
      co.deposit_refund_amount AS "depositRefundAmount",
      co.supplement_amount AS "supplementAmount",
      co.deduction_amount AS "deductionAmount",
      co.remark AS "remark"
    FROM check_outs co
    INNER JOIN check_ins ci ON ci.check_in_id = co.check_in_id
    INNER JOIN rooms r ON r.room_id = co.room_id
    INNER JOIN room_types rt ON rt.room_type_id = r.room_type_id
    INNER JOIN guests g ON g.guest_id = co.guest_id
    WHERE co.hotel_id = ${hotelId}::uuid
      AND co.actual_check_out_at >= ${start}
      AND co.actual_check_out_at < ${end}
      ${roomTypeSql("r", filters)}
      ${checkOutStatusSql(filters)}
      ${checkOutPaymentSql("co", filters)}
    ORDER BY co.actual_check_out_at DESC
    LIMIT 1000
  `;

  return {
    columns: [
      { key: "checkOutNo", label: "退房单号" },
      { key: "roomNo", label: "房间号" },
      { key: "roomTypeName", label: "房型" },
      { key: "guestName", label: "客户姓名" },
      { key: "phone", label: "手机号" },
      { key: "actualCheckOutAt", label: "实际退房时间", type: "datetime" },
      { key: "stayDays", label: "入住天数", type: "number" },
      { key: "paidAmount", label: "实收金额", type: "currency" },
      { key: "depositRefundAmount", label: "押金退还", type: "currency" },
      { key: "supplementAmount", label: "补收金额", type: "currency" },
      { key: "deductionAmount", label: "应扣金额", type: "currency" },
      { key: "remark", label: "备注" }
    ],
    rows: rows.map((row) => ({
      ...row,
      actualCheckOutAt: formatDateTime(row.actualCheckOutAt),
      paidAmount: moneyValue(row.paidAmount),
      depositRefundAmount: moneyValue(row.depositRefundAmount),
      supplementAmount: moneyValue(row.supplementAmount),
      deductionAmount: moneyValue(row.deductionAmount)
    }))
  };
}

async function getReservationRows(
  hotelId: string,
  filters: NormalizedReportFilters
): Promise<ReportTableResult> {
  const start = toStartOfDay(filters.startDate);
  const end = toNextDay(filters.endDate);

  type Row = {
    reservationNo: string;
    guestName: string;
    phone: string | null;
    roomTypeName: string;
    roomNo: string | null;
    expectedCheckInDate: Date;
    expectedCheckOutDate: Date;
    stayDays: number;
    source: string;
    prepaidAmount: unknown;
    status: string;
    createdAt: Date;
  };

  const rows = await prisma.$queryRaw<Row[]>`
    SELECT
      rs.reservation_no AS "reservationNo",
      g.guest_name AS "guestName",
      g.phone AS "phone",
      rt.room_type_name AS "roomTypeName",
      r.room_no AS "roomNo",
      rs.expected_check_in_date AS "expectedCheckInDate",
      rs.expected_check_out_date AS "expectedCheckOutDate",
      rs.stay_days AS "stayDays",
      rs.source AS "source",
      rs.prepaid_amount AS "prepaidAmount",
      rs.status::text AS "status",
      rs.created_at AS "createdAt"
    FROM reservations rs
    INNER JOIN guests g ON g.guest_id = rs.guest_id
    INNER JOIN room_types rt ON rt.room_type_id = rs.room_type_id
    LEFT JOIN rooms r ON r.room_id = rs.room_id
    WHERE rs.hotel_id = ${hotelId}::uuid
      AND rs.created_at >= ${start}
      AND rs.created_at < ${end}
      ${reservationRoomTypeSql("rs", filters)}
      ${reservationStatusSql("rs", filters)}
      ${reservationPaymentSql("rs", filters)}
    ORDER BY rs.created_at DESC
    LIMIT 1000
  `;

  return {
    columns: [
      { key: "reservationNo", label: "预订单号" },
      { key: "guestName", label: "客户姓名" },
      { key: "phone", label: "手机号" },
      { key: "roomTypeName", label: "预订房型" },
      { key: "roomNo", label: "预订房间" },
      { key: "expectedCheckInDate", label: "预计入住日期", type: "date" },
      { key: "expectedCheckOutDate", label: "预计退房日期", type: "date" },
      { key: "stayDays", label: "入住天数", type: "number" },
      { key: "source", label: "预订来源" },
      { key: "prepaidAmount", label: "预付金额", type: "currency" },
      { key: "status", label: "状态" },
      { key: "createdAt", label: "创建时间", type: "datetime" }
    ],
    rows: rows.map((row) => ({
      ...row,
      expectedCheckInDate: formatDate(row.expectedCheckInDate),
      expectedCheckOutDate: formatDate(row.expectedCheckOutDate),
      prepaidAmount: moneyValue(row.prepaidAmount),
      status: statusLabels[row.status] ?? row.status,
      createdAt: formatDateTime(row.createdAt)
    }))
  };
}

async function getFinanceRows(
  hotelId: string,
  filters: NormalizedReportFilters
): Promise<ReportTableResult> {
  return getFinanceLikeRows(hotelId, filters, false);
}

async function getDepositRows(
  hotelId: string,
  filters: NormalizedReportFilters
): Promise<ReportTableResult> {
  return getFinanceLikeRows(hotelId, filters, true);
}

async function getFinanceLikeRows(
  hotelId: string,
  filters: NormalizedReportFilters,
  depositOnly: boolean
): Promise<ReportTableResult> {
  const start = toStartOfDay(filters.startDate);
  const end = toNextDay(filters.endDate);

  type Row = {
    transactionNo: string;
    roomNo: string | null;
    roomTypeName: string | null;
    guestName: string | null;
    businessType: string;
    incomeAmount: unknown;
    expenseAmount: unknown;
    isRevenue: boolean;
    paymentMethod: string;
    operatorName: string | null;
    createdAt: Date;
    remark: string | null;
  };

  const rows = await prisma.$queryRaw<Row[]>`
    SELECT
      ft.transaction_no AS "transactionNo",
      r.room_no AS "roomNo",
      rt.room_type_name AS "roomTypeName",
      g.guest_name AS "guestName",
      ft.business_type::text AS "businessType",
      ft.income_amount AS "incomeAmount",
      ft.expense_amount AS "expenseAmount",
      ft.is_revenue AS "isRevenue",
      ft.payment_method::text AS "paymentMethod",
      e.employee_name AS "operatorName",
      ft.created_at AS "createdAt",
      ft.remark AS "remark"
    FROM finance_transactions ft
    LEFT JOIN rooms r ON r.room_id = ft.room_id
    LEFT JOIN room_types rt ON rt.room_type_id = r.room_type_id
    LEFT JOIN guests g ON g.guest_id = ft.guest_id
    LEFT JOIN employees e ON e.employee_id = ft.created_by
    WHERE ft.hotel_id = ${hotelId}::uuid
      AND ft.created_at >= ${start}
      AND ft.created_at < ${end}
      ${paymentSql("ft", filters)}
      ${roomTypeSql("r", filters)}
      ${
        depositOnly
          ? Prisma.sql`AND ft.business_type IN ('check_in_deposit', 'deposit_collected', 'deposit_refunded', 'deposit_deduction')`
          : Prisma.empty
      }
    ORDER BY ft.created_at DESC, ft.transaction_no DESC
    LIMIT 1000
  `;

  return {
    columns: [
      { key: "transactionNo", label: "流水编号" },
      { key: "createdAt", label: "创建时间", type: "datetime" },
      { key: "roomNo", label: "房间号" },
      { key: "roomTypeName", label: "房型" },
      { key: "guestName", label: "客户姓名" },
      { key: "businessType", label: "业务类型" },
      { key: "incomeAmount", label: "收入金额", type: "currency" },
      { key: "expenseAmount", label: "支出金额", type: "currency" },
      { key: "isRevenue", label: "计入营业收入" },
      { key: "paymentMethod", label: "支付方式" },
      { key: "operatorName", label: "操作员工" },
      { key: "remark", label: "备注" }
    ],
    rows: rows.map((row) => ({
      ...row,
      createdAt: formatDateTime(row.createdAt),
      businessType: businessTypeLabels[row.businessType] ?? row.businessType,
      incomeAmount: moneyValue(row.incomeAmount),
      expenseAmount: moneyValue(row.expenseAmount),
      isRevenue: row.isRevenue ? "是" : "否",
      paymentMethod: paymentMethodLabels[row.paymentMethod] ?? row.paymentMethod
    }))
  };
}

async function getCustomerConsumptionRows(
  hotelId: string,
  filters: NormalizedReportFilters
): Promise<ReportTableResult> {
  const start = toStartOfDay(filters.startDate);
  const end = toNextDay(filters.endDate);

  type Row = {
    guestName: string;
    phone: string | null;
    memberLevel: string;
    checkInCount: number;
    reservationCount: number;
    consumptionAmount: unknown;
    refundAmount: unknown;
    lastCheckInAt: Date | null;
  };

  const rows = await prisma.$queryRaw<Row[]>`
    WITH checkin_stats AS (
      SELECT
        ci.guest_id,
        COUNT(*)::int AS check_in_count,
        MAX(ci.check_in_at) AS last_check_in_at
      FROM check_ins ci
      INNER JOIN rooms r ON r.room_id = ci.room_id
      WHERE ci.hotel_id = ${hotelId}::uuid
        AND ci.check_in_at >= ${start}
        AND ci.check_in_at < ${end}
        ${roomTypeSql("r", filters)}
        ${checkInStatusSql("ci", filters)}
        ${checkInPaymentSql("ci", filters)}
      GROUP BY ci.guest_id
    ),
    reservation_stats AS (
      SELECT
        rs.guest_id,
        COUNT(*)::int AS reservation_count
      FROM reservations rs
      WHERE rs.hotel_id = ${hotelId}::uuid
        AND rs.created_at >= ${start}
        AND rs.created_at < ${end}
        ${reservationRoomTypeSql("rs", filters)}
        ${reservationStatusSql("rs", filters)}
        ${reservationPaymentSql("rs", filters)}
      GROUP BY rs.guest_id
    ),
    finance_stats AS (
      SELECT
        ft.guest_id,
        COALESCE(SUM(CASE WHEN ft.is_revenue THEN ft.income_amount ELSE 0 END), 0) AS consumption_amount,
        COALESCE(SUM(CASE WHEN ft.business_type IN ('deposit_refunded', 'refund') THEN ft.expense_amount ELSE 0 END), 0) AS refund_amount
      FROM finance_transactions ft
      LEFT JOIN rooms r ON r.room_id = ft.room_id
      WHERE ft.hotel_id = ${hotelId}::uuid
        AND ft.guest_id IS NOT NULL
        AND ft.created_at >= ${start}
        AND ft.created_at < ${end}
        ${paymentSql("ft", filters)}
        ${roomTypeSql("r", filters)}
      GROUP BY ft.guest_id
    )
    SELECT
      g.guest_name AS "guestName",
      g.phone AS "phone",
      g.member_level AS "memberLevel",
      COALESCE(ci.check_in_count, 0)::int AS "checkInCount",
      COALESCE(rs.reservation_count, 0)::int AS "reservationCount",
      COALESCE(ft.consumption_amount, 0) AS "consumptionAmount",
      COALESCE(ft.refund_amount, 0) AS "refundAmount",
      ci.last_check_in_at AS "lastCheckInAt"
    FROM guests g
    LEFT JOIN checkin_stats ci ON ci.guest_id = g.guest_id
    LEFT JOIN reservation_stats rs ON rs.guest_id = g.guest_id
    LEFT JOIN finance_stats ft ON ft.guest_id = g.guest_id
    WHERE g.hotel_id = ${hotelId}::uuid
      AND (
        COALESCE(ci.check_in_count, 0) > 0
        OR COALESCE(rs.reservation_count, 0) > 0
        OR COALESCE(ft.consumption_amount, 0) > 0
      )
    ORDER BY "consumptionAmount" DESC, "lastCheckInAt" DESC NULLS LAST
    LIMIT 1000
  `;

  return {
    columns: [
      { key: "guestName", label: "客户姓名" },
      { key: "phone", label: "手机号" },
      { key: "memberLevel", label: "会员等级" },
      { key: "checkInCount", label: "入住次数", type: "number" },
      { key: "reservationCount", label: "预订次数", type: "number" },
      { key: "consumptionAmount", label: "消费金额", type: "currency" },
      { key: "refundAmount", label: "退款金额", type: "currency" },
      { key: "lastCheckInAt", label: "最近入住时间", type: "datetime" }
    ],
    rows: rows.map((row) => ({
      ...row,
      consumptionAmount: moneyValue(row.consumptionAmount),
      refundAmount: moneyValue(row.refundAmount),
      lastCheckInAt: row.lastCheckInAt ? formatDateTime(row.lastCheckInAt) : "-"
    }))
  };
}

async function getOccupancyRows(
  hotelId: string,
  filters: NormalizedReportFilters
): Promise<ReportTableResult> {
  const start = toStartOfDay(filters.startDate);
  const end = toNextDay(filters.endDate);

  type Row = {
    roomTypeName: string;
    roomCount: number;
    occupiedRoomCount: number;
    checkInCount: number;
    occupancyRate: number;
    roomFeeAmount: unknown;
  };

  const rows = await prisma.$queryRaw<Row[]>`
    SELECT
      rt.room_type_name AS "roomTypeName",
      COUNT(DISTINCT r.room_id)::int AS "roomCount",
      COUNT(DISTINCT CASE
        WHEN ci.check_in_id IS NOT NULL THEN r.room_id
      END)::int AS "occupiedRoomCount",
      COUNT(DISTINCT ci.check_in_id)::int AS "checkInCount",
      CASE
        WHEN COUNT(DISTINCT r.room_id) = 0 THEN 0
        ELSE ROUND((COUNT(DISTINCT CASE WHEN ci.check_in_id IS NOT NULL THEN r.room_id END)::numeric / COUNT(DISTINCT r.room_id)::numeric) * 100, 2)
      END AS "occupancyRate",
      COALESCE(SUM(ci.room_fee_amount), 0) AS "roomFeeAmount"
    FROM room_types rt
    INNER JOIN rooms r ON r.room_type_id = rt.room_type_id
    LEFT JOIN check_ins ci ON ci.room_id = r.room_id
      AND ci.status <> 'cancelled'
      AND ci.check_in_at < ${end}
      AND ci.expected_check_out_at >= ${start}
      ${checkInPaymentSql("ci", filters)}
    WHERE rt.hotel_id = ${hotelId}::uuid
      ${roomTypeSql("r", filters)}
    GROUP BY rt.room_type_id, rt.room_type_name
    ORDER BY rt.room_type_name ASC
  `;

  return {
    columns: [
      { key: "roomTypeName", label: "房型" },
      { key: "roomCount", label: "房间数", type: "number" },
      { key: "occupiedRoomCount", label: "入住房间数", type: "number" },
      { key: "checkInCount", label: "入住记录数", type: "number" },
      { key: "occupancyRate", label: "入住率", type: "percent" },
      { key: "roomFeeAmount", label: "房费收入", type: "currency" }
    ],
    rows: rows.map((row) => ({
      ...row,
      occupancyRate: Number(row.occupancyRate),
      roomFeeAmount: moneyValue(row.roomFeeAmount)
    }))
  };
}

async function sumFinanceAmount(
  hotelId: string,
  filters: NormalizedReportFilters,
  kind: "revenue" | "refund" | "supplement"
) {
  const start = toStartOfDay(filters.startDate);
  const end = toNextDay(filters.endDate);
  const kindSql =
    kind === "revenue"
      ? Prisma.sql`AND ft.is_revenue = true`
      : kind === "refund"
        ? Prisma.sql`AND ft.business_type IN ('deposit_refunded', 'refund')`
        : Prisma.sql`AND ft.business_type = 'supplement'`;
  const amountExpression =
    kind === "refund"
      ? Prisma.sql`ft.expense_amount`
      : Prisma.sql`ft.income_amount`;

  return prisma.$queryRaw<MoneyRow[]>`
    SELECT COALESCE(SUM(${amountExpression}), 0) AS "amount"
    FROM finance_transactions ft
    LEFT JOIN rooms r ON r.room_id = ft.room_id
    WHERE ft.hotel_id = ${hotelId}::uuid
      AND ft.created_at >= ${start}
      AND ft.created_at < ${end}
      ${kindSql}
      ${paymentSql("ft", filters)}
      ${roomTypeSql("r", filters)}
  `;
}

async function sumDepositBalance(
  hotelId: string,
  filters: NormalizedReportFilters
) {
  return prisma.$queryRaw<MoneyRow[]>`
    SELECT COALESCE(SUM(ci.deposit_amount), 0) AS "amount"
    FROM check_ins ci
    INNER JOIN rooms r ON r.room_id = ci.room_id
    WHERE ci.hotel_id = ${hotelId}::uuid
      AND ci.status = 'active'
      ${roomTypeSql("r", filters)}
  `;
}

async function countCheckIns(hotelId: string, filters: NormalizedReportFilters) {
  const start = toStartOfDay(filters.startDate);
  const end = toNextDay(filters.endDate);

  return prisma.$queryRaw<CountRow[]>`
    SELECT COUNT(*)::int AS "count"
    FROM check_ins ci
    INNER JOIN rooms r ON r.room_id = ci.room_id
    WHERE ci.hotel_id = ${hotelId}::uuid
      AND ci.check_in_at >= ${start}
      AND ci.check_in_at < ${end}
      ${roomTypeSql("r", filters)}
      ${checkInStatusSql("ci", filters)}
      ${checkInPaymentSql("ci", filters)}
  `;
}

async function countCheckOuts(hotelId: string, filters: NormalizedReportFilters) {
  const start = toStartOfDay(filters.startDate);
  const end = toNextDay(filters.endDate);

  return prisma.$queryRaw<CountRow[]>`
    SELECT COUNT(*)::int AS "count"
    FROM check_outs co
    INNER JOIN rooms r ON r.room_id = co.room_id
    WHERE co.hotel_id = ${hotelId}::uuid
      AND co.actual_check_out_at >= ${start}
      AND co.actual_check_out_at < ${end}
      ${roomTypeSql("r", filters)}
      ${checkOutStatusSql(filters)}
      ${checkOutPaymentSql("co", filters)}
  `;
}

async function countReservations(
  hotelId: string,
  filters: NormalizedReportFilters
) {
  const start = toStartOfDay(filters.startDate);
  const end = toNextDay(filters.endDate);

  return prisma.$queryRaw<CountRow[]>`
    SELECT COUNT(*)::int AS "count"
    FROM reservations rs
    WHERE rs.hotel_id = ${hotelId}::uuid
      AND rs.created_at >= ${start}
      AND rs.created_at < ${end}
      ${reservationRoomTypeSql("rs", filters)}
      ${reservationStatusSql("rs", filters)}
      ${reservationPaymentSql("rs", filters)}
  `;
}

async function countRooms(hotelId: string, filters: NormalizedReportFilters) {
  return prisma.$queryRaw<CountRow[]>`
    SELECT COUNT(*)::int AS "count"
    FROM rooms r
    WHERE r.hotel_id = ${hotelId}::uuid
      AND r.status <> 'inactive'
      ${roomTypeSql("r", filters)}
  `;
}

function paymentSql(alias: "ft", filters: NormalizedReportFilters) {
  if (!filters.paymentMethod) {
    return Prisma.empty;
  }

  return Prisma.sql`AND ${Prisma.raw(alias)}.payment_method = ${paymentMethodToDb[filters.paymentMethod]}::payment_method`;
}

function roomTypeSql(alias: "r", filters: NormalizedReportFilters) {
  if (!filters.roomTypeId) {
    return Prisma.empty;
  }

  return Prisma.sql`AND ${Prisma.raw(alias)}.room_type_id = ${filters.roomTypeId}::uuid`;
}

function reservationRoomTypeSql(
  alias: "rs",
  filters: NormalizedReportFilters
) {
  if (!filters.roomTypeId) {
    return Prisma.empty;
  }

  return Prisma.sql`AND ${Prisma.raw(alias)}.room_type_id = ${filters.roomTypeId}::uuid`;
}

function checkInPaymentSql(alias: "ci", filters: NormalizedReportFilters) {
  if (!filters.paymentMethod) {
    return Prisma.empty;
  }

  return Prisma.sql`AND EXISTS (
    SELECT 1
    FROM finance_transactions ft_payment
    WHERE ft_payment.check_in_id = ${Prisma.raw(alias)}.check_in_id
      AND ft_payment.hotel_id = ${Prisma.raw(alias)}.hotel_id
      AND ft_payment.payment_method = ${paymentMethodToDb[filters.paymentMethod]}::payment_method
  )`;
}

function checkOutPaymentSql(alias: "co", filters: NormalizedReportFilters) {
  if (!filters.paymentMethod) {
    return Prisma.empty;
  }

  return Prisma.sql`AND EXISTS (
    SELECT 1
    FROM finance_transactions ft_payment
    WHERE ft_payment.check_out_id = ${Prisma.raw(alias)}.check_out_id
      AND ft_payment.hotel_id = ${Prisma.raw(alias)}.hotel_id
      AND ft_payment.payment_method = ${paymentMethodToDb[filters.paymentMethod]}::payment_method
  )`;
}

function reservationPaymentSql(alias: "rs", filters: NormalizedReportFilters) {
  if (!filters.paymentMethod) {
    return Prisma.empty;
  }

  return Prisma.sql`AND EXISTS (
    SELECT 1
    FROM finance_transactions ft_payment
    WHERE ft_payment.reservation_id = ${Prisma.raw(alias)}.reservation_id
      AND ft_payment.hotel_id = ${Prisma.raw(alias)}.hotel_id
      AND ft_payment.payment_method = ${paymentMethodToDb[filters.paymentMethod]}::payment_method
  )`;
}

function checkInStatusSql(alias: "ci", filters: NormalizedReportFilters) {
  if (!filters.status) {
    return Prisma.empty;
  }

  if (!["ACTIVE", "CHECKED_OUT", "CANCELLED"].includes(filters.status)) {
    return Prisma.sql`AND 1 = 0`;
  }

  return Prisma.sql`AND ${Prisma.raw(alias)}.status = ${statusToDb[filters.status]}::check_in_status`;
}

function checkOutStatusSql(filters: NormalizedReportFilters) {
  if (!filters.status || filters.status === "CHECKED_OUT") {
    return Prisma.empty;
  }

  return Prisma.sql`AND 1 = 0`;
}

function reservationStatusSql(alias: "rs", filters: NormalizedReportFilters) {
  if (!filters.status) {
    return Prisma.empty;
  }

  if (!["PENDING", "CHECKED_IN", "CANCELLED", "NO_SHOW"].includes(filters.status)) {
    return Prisma.sql`AND 1 = 0`;
  }

  return Prisma.sql`AND ${Prisma.raw(alias)}.status = ${statusToDb[filters.status]}::reservation_status`;
}

function toStartOfDay(value: string) {
  const date = new Date(`${value}T00:00:00`);
  date.setHours(0, 0, 0, 0);
  return date;
}

function toNextDay(value: string) {
  const date = toStartOfDay(value);
  date.setDate(date.getDate() + 1);
  return date;
}

function normalizeDateInput(value?: string) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return undefined;
  }

  return value;
}

function toDateInput(date: Date) {
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return localDate.toISOString().slice(0, 10);
}

function formatDateTime(value: Date) {
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  }).format(value);
}

function formatDate(value: Date) {
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(value);
}

function money(row: MoneyRow[] | undefined) {
  return moneyValue(row?.[0]?.amount);
}

function moneyValue(value: unknown) {
  return toNumber(value) ?? 0;
}
