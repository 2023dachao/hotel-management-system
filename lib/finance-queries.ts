import { Prisma } from "@prisma/client";
import {
  buildFinanceWhere,
  getCurrentMonthStart,
  getNextDay,
  getTodayStart,
  money,
  type FinanceFilters,
  type FinanceOverview,
  type FinanceTransactionDetailRow,
  type FinanceTransactionRow
} from "@/lib/finance-api";
import { prisma } from "@/lib/prisma";

type MoneyRow = {
  amount: unknown | null;
};

export async function getFinanceOverview(hotelId: string): Promise<FinanceOverview> {
  const todayStart = getTodayStart();
  const todayEnd = getNextDay(todayStart);
  const monthStart = getCurrentMonthStart();

  const [
    todayIncome,
    monthIncome,
    totalIncome,
    depositTotal,
    refundedDeposit,
    deductedDeposit,
    unreturnedDeposit,
    checkoutPaidAmount,
    checkoutRefundAmount,
    checkoutSupplementAmount
  ] = await Promise.all([
    sumRevenue(hotelId, todayStart, todayEnd),
    sumRevenue(hotelId, monthStart),
    sumRevenue(hotelId),
    prisma.$queryRaw<MoneyRow[]>`
      SELECT COALESCE(SUM(income_amount), 0) AS "amount"
      FROM finance_transactions
      WHERE hotel_id = ${hotelId}::uuid
        AND business_type IN ('check_in_deposit', 'deposit_collected')
    `,
    prisma.$queryRaw<MoneyRow[]>`
      SELECT COALESCE(SUM(expense_amount), 0) AS "amount"
      FROM finance_transactions
      WHERE hotel_id = ${hotelId}::uuid
        AND (business_type = 'deposit_refunded'
         OR (business_type = 'refund' AND check_out_id IS NOT NULL)
        )
    `,
    prisma.$queryRaw<MoneyRow[]>`
      SELECT COALESCE(SUM(income_amount), 0) AS "amount"
      FROM finance_transactions
      WHERE hotel_id = ${hotelId}::uuid
        AND business_type = 'deposit_deduction'
    `,
    prisma.$queryRaw<MoneyRow[]>`
      SELECT
        COALESCE((SELECT SUM(deposit_amount) FROM check_ins WHERE hotel_id = ${hotelId}::uuid AND status = 'active'), 0)
        AS "amount"
    `,
    prisma.$queryRaw<MoneyRow[]>`
      SELECT COALESCE(SUM(income_amount), 0) AS "amount"
      FROM finance_transactions
      WHERE hotel_id = ${hotelId}::uuid
        AND business_type IN ('room_fee_income', 'check_out_settlement', 'damage_compensation', 'extra_consumption')
    `,
    prisma.$queryRaw<MoneyRow[]>`
      SELECT COALESCE(SUM(expense_amount), 0) AS "amount"
      FROM finance_transactions
      WHERE hotel_id = ${hotelId}::uuid
        AND (business_type = 'deposit_refunded'
         OR (business_type = 'refund' AND check_out_id IS NOT NULL)
        )
    `,
    prisma.$queryRaw<MoneyRow[]>`
      SELECT COALESCE(SUM(income_amount), 0) AS "amount"
      FROM finance_transactions
      WHERE hotel_id = ${hotelId}::uuid
        AND business_type = 'supplement'
    `
  ]);

  return {
    todayIncome: money(todayIncome),
    monthIncome: money(monthIncome),
    totalIncome: money(totalIncome),
    depositTotal: money(depositTotal),
    refundedDeposit: money(refundedDeposit),
    deductedDeposit: money(deductedDeposit),
    unreturnedDeposit: money(unreturnedDeposit),
    checkoutPaidAmount: money(checkoutPaidAmount),
    checkoutRefundAmount: money(checkoutRefundAmount),
    checkoutSupplementAmount: money(checkoutSupplementAmount)
  };
}

export async function listFinanceTransactions(
  hotelId: string,
  filters: FinanceFilters = {}
) {
  const where = buildFinanceWhere(filters, hotelId);

  return prisma.$queryRaw<FinanceTransactionRow[]>`
    SELECT
      ft.finance_transaction_id AS "financeTransactionId",
      ft.transaction_no AS "transactionNo",
      r.room_no AS "roomNo",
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
    LEFT JOIN guests g ON g.guest_id = ft.guest_id
    LEFT JOIN employees e ON e.employee_id = ft.created_by
    WHERE ${where}
    ORDER BY ft.created_at DESC, ft.transaction_no DESC
    LIMIT 300
  `;
}

export async function getFinanceTransactionDetail(
  financeTransactionId: string,
  hotelId: string
) {
  const rows = await prisma.$queryRaw<FinanceTransactionDetailRow[]>`
    SELECT
      ft.finance_transaction_id AS "financeTransactionId",
      ft.transaction_no AS "transactionNo",
      r.room_no AS "roomNo",
      rt.room_type_name AS "roomTypeName",
      g.guest_name AS "guestName",
      g.phone AS "phone",
      ft.business_type::text AS "businessType",
      ft.income_amount AS "incomeAmount",
      ft.expense_amount AS "expenseAmount",
      ft.is_revenue AS "isRevenue",
      ft.payment_method::text AS "paymentMethod",
      e.employee_name AS "operatorName",
      ci.check_in_no AS "checkInNo",
      co.check_out_no AS "checkOutNo",
      rs.reservation_no AS "reservationNo",
      ft.created_at AS "createdAt",
      ft.remark AS "remark"
    FROM finance_transactions ft
    LEFT JOIN rooms r ON r.room_id = ft.room_id
    LEFT JOIN room_types rt ON rt.room_type_id = r.room_type_id
    LEFT JOIN guests g ON g.guest_id = ft.guest_id
    LEFT JOIN employees e ON e.employee_id = ft.created_by
    LEFT JOIN check_ins ci ON ci.check_in_id = ft.check_in_id
    LEFT JOIN check_outs co ON co.check_out_id = ft.check_out_id
    LEFT JOIN reservations rs ON rs.reservation_id = ft.reservation_id
    WHERE ft.finance_transaction_id = ${financeTransactionId}::uuid
      AND ft.hotel_id = ${hotelId}::uuid
    LIMIT 1
  `;

  return rows[0] ?? null;
}

async function sumRevenue(hotelId: string, start?: Date, end?: Date) {
  const conditions: Prisma.Sql[] = [
    Prisma.sql`hotel_id = ${hotelId}::uuid`
  ];

  if (start) {
    conditions.push(Prisma.sql`created_at >= ${start}`);
  }

  if (end) {
    conditions.push(Prisma.sql`created_at < ${end}`);
  }

  const where = Prisma.join(conditions, " AND ");

  return prisma.$queryRaw<MoneyRow[]>`
    SELECT COALESCE(SUM(income_amount), 0) AS "amount"
    FROM finance_transactions
    WHERE ${where}
      AND is_revenue = true
  `;
}
