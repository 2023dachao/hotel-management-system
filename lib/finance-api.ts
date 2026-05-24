import { Prisma } from "@prisma/client";
import type { OperationTypeCode } from "@/lib/operation-log-constants";
import { createOperationLog } from "@/lib/operation-log";
import { toNumber } from "@/lib/room-type-api";
import type {
  FinanceBusinessTypeValue,
  PaymentMethodValue
} from "@/lib/validations/finance";

type QueryClient = Prisma.TransactionClient;

export type FinanceFilters = {
  startDate?: string;
  endDate?: string;
  paymentMethod?: PaymentMethodValue | "";
  businessType?: FinanceBusinessTypeValue | "";
};

export type FinanceTransactionInput = {
  hotelId: string;
  businessType: FinanceBusinessTypeValue;
  incomeAmount?: number;
  expenseAmount?: number;
  isRevenue?: boolean;
  paymentMethod: PaymentMethodValue;
  roomId?: string | null;
  guestId?: string | null;
  checkInId?: string | null;
  checkOutId?: string | null;
  reservationId?: string | null;
  remark?: string | null;
  createdById?: string | null;
  createdAt?: Date;
};

export type FinanceTransactionRow = {
  financeTransactionId: string;
  transactionNo: string;
  roomNo: string | null;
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

export type FinanceTransactionDetailRow = FinanceTransactionRow & {
  checkInNo: string | null;
  checkOutNo: string | null;
  reservationNo: string | null;
  roomTypeName: string | null;
  phone: string | null;
};

export type FinanceOverview = {
  todayIncome: number;
  monthIncome: number;
  totalIncome: number;
  depositTotal: number;
  refundedDeposit: number;
  deductedDeposit: number;
  unreturnedDeposit: number;
  checkoutPaidAmount: number;
  checkoutRefundAmount: number;
  checkoutSupplementAmount: number;
};

type MoneyRow = {
  amount: unknown | null;
};

const businessTypeToDb: Record<FinanceBusinessTypeValue, string> = {
  CHECK_IN_DEPOSIT: "check_in_deposit",
  CHECK_OUT_SETTLEMENT: "check_out_settlement",
  RESERVATION_PREPAY: "reservation_prepay",
  REFUND: "refund",
  SUPPLEMENT: "supplement",
  ROOM_FEE_INCOME: "room_fee_income",
  DEPOSIT_COLLECTED: "deposit_collected",
  DEPOSIT_REFUNDED: "deposit_refunded",
  DEPOSIT_DEDUCTION: "deposit_deduction",
  DAMAGE_COMPENSATION: "damage_compensation",
  EXTRA_CONSUMPTION: "extra_consumption"
};

const paymentMethodToDb: Record<PaymentMethodValue, string> = {
  CASH: "cash",
  WECHAT: "wechat",
  ALIPAY: "alipay",
  BANK_CARD: "bank_card",
  OTHER: "other"
};

const financeBusinessTypeLabels: Record<FinanceBusinessTypeValue, string> = {
  CHECK_IN_DEPOSIT: "入住押金",
  CHECK_OUT_SETTLEMENT: "退房结算",
  RESERVATION_PREPAY: "预订预付款",
  REFUND: "退款",
  SUPPLEMENT: "补收金额",
  ROOM_FEE_INCOME: "房费收入",
  DEPOSIT_COLLECTED: "押金收取",
  DEPOSIT_REFUNDED: "押金退还",
  DEPOSIT_DEDUCTION: "押金扣款",
  DAMAGE_COMPENSATION: "损坏赔偿",
  EXTRA_CONSUMPTION: "额外消费"
};

export function createFinanceTransactionNo(now = new Date()) {
  const pad = (value: number) => value.toString().padStart(2, "0");
  const datePart = [
    now.getFullYear(),
    pad(now.getMonth() + 1),
    pad(now.getDate())
  ].join("");
  const timePart = [
    pad(now.getHours()),
    pad(now.getMinutes()),
    pad(now.getSeconds())
  ].join("");
  const randomPart = crypto.randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase();

  return `FT${datePart}${timePart}${randomPart}`;
}

export async function createFinanceTransaction(
  tx: QueryClient,
  input: FinanceTransactionInput
) {
  const incomeAmount = input.incomeAmount ?? 0;
  const expenseAmount = input.expenseAmount ?? 0;

  if (incomeAmount <= 0 && expenseAmount <= 0) {
    return null;
  }

  const now = input.createdAt ?? new Date();
  const financeTransactionId = crypto.randomUUID();
  const businessType = businessTypeToDb[input.businessType];
  const paymentMethod = paymentMethodToDb[input.paymentMethod];

  await tx.$executeRaw`
    INSERT INTO finance_transactions (
      finance_transaction_id,
      hotel_id,
      transaction_no,
      business_type,
      income_amount,
      expense_amount,
      is_revenue,
      payment_method,
      room_id,
      guest_id,
      check_in_id,
      check_out_id,
      reservation_id,
      remark,
      created_by,
      created_at,
      updated_at
    )
    VALUES (
      ${financeTransactionId}::uuid,
      ${input.hotelId}::uuid,
      ${createFinanceTransactionNo(now)},
      ${businessType}::finance_business_type,
      ${incomeAmount},
      ${expenseAmount},
      ${input.isRevenue ?? false},
      ${paymentMethod}::payment_method,
      ${input.roomId ?? null}::uuid,
      ${input.guestId ?? null}::uuid,
      ${input.checkInId ?? null}::uuid,
      ${input.checkOutId ?? null}::uuid,
      ${input.reservationId ?? null}::uuid,
      ${input.remark ?? null},
      ${input.createdById ?? null}::uuid,
      ${now},
      ${now}
    )
  `;

  await createOperationLog(tx, {
    hotelId: input.hotelId,
    employeeId: input.createdById ?? null,
    moduleCode: "finance",
    operationType: input.businessType as OperationTypeCode,
    operationObject: financeTransactionId,
    operationContent: `${financeBusinessTypeLabels[input.businessType]}：收入 ${incomeAmount}，支出 ${expenseAmount}`,
    remark: input.remark ?? null,
    createdAt: now
  });

  return financeTransactionId;
}

export function serializeFinanceTransaction(row: FinanceTransactionRow) {
  return {
    financeTransactionId: row.financeTransactionId,
    transactionNo: row.transactionNo,
    roomNo: row.roomNo,
    guestName: row.guestName,
    businessType: row.businessType.toUpperCase(),
    incomeAmount: toNumber(row.incomeAmount) ?? 0,
    expenseAmount: toNumber(row.expenseAmount) ?? 0,
    isRevenue: row.isRevenue,
    paymentMethod: row.paymentMethod.toUpperCase(),
    operatorName: row.operatorName,
    createdAt: row.createdAt.toISOString(),
    remark: row.remark
  };
}

export function serializeFinanceTransactionDetail(row: FinanceTransactionDetailRow) {
  return {
    ...serializeFinanceTransaction(row),
    checkInNo: row.checkInNo,
    checkOutNo: row.checkOutNo,
    reservationNo: row.reservationNo,
    roomTypeName: row.roomTypeName,
    phone: row.phone
  };
}

export function normalizeFinanceFilters(filters: FinanceFilters) {
  const startDate = filters.startDate?.trim() || undefined;
  const endDate = filters.endDate?.trim() || undefined;

  return {
    startDate,
    endDate,
    paymentMethod: filters.paymentMethod || undefined,
    businessType: filters.businessType || undefined
  };
}

export function buildFinanceWhere(filters: FinanceFilters, hotelId: string) {
  const normalized = normalizeFinanceFilters(filters);
  const conditions: Prisma.Sql[] = [
    Prisma.sql`ft.hotel_id = ${hotelId}::uuid`
  ];

  if (normalized.startDate) {
    conditions.push(Prisma.sql`ft.created_at >= ${toStartOfDay(normalized.startDate)}`);
  }

  if (normalized.endDate) {
    conditions.push(Prisma.sql`ft.created_at < ${toNextDay(normalized.endDate)}`);
  }

  if (normalized.paymentMethod) {
    conditions.push(
      Prisma.sql`ft.payment_method = ${paymentMethodToDb[normalized.paymentMethod]}::payment_method`
    );
  }

  if (normalized.businessType) {
    conditions.push(
      Prisma.sql`ft.business_type = ${businessTypeToDb[normalized.businessType]}::finance_business_type`
    );
  }

  return Prisma.join(conditions, " AND ");
}

export function toStartOfDay(value: string) {
  const date = new Date(`${value}T00:00:00`);
  date.setHours(0, 0, 0, 0);
  return date;
}

export function toNextDay(value: string) {
  const date = toStartOfDay(value);
  date.setDate(date.getDate() + 1);
  return date;
}

export function getCurrentMonthStart(now = new Date()) {
  return new Date(now.getFullYear(), now.getMonth(), 1);
}

export function getTodayStart(now = new Date()) {
  const date = new Date(now);
  date.setHours(0, 0, 0, 0);
  return date;
}

export function getNextDay(date: Date) {
  const next = new Date(date);
  next.setDate(date.getDate() + 1);
  return next;
}

export function money(row: MoneyRow[] | undefined) {
  return toNumber(row?.[0]?.amount) ?? 0;
}
