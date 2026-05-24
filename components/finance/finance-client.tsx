"use client";

import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import {
  Eye,
  Filter,
  Loader2,
  ReceiptText,
  RotateCcw,
  TrendingDown,
  TrendingUp,
  WalletCards,
  X
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import type {
  FinanceBusinessTypeValue,
  PaymentMethodValue
} from "@/lib/validations/finance";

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

export type FinanceTransactionItem = {
  financeTransactionId: string;
  transactionNo: string;
  roomNo: string | null;
  guestName: string | null;
  businessType: string;
  incomeAmount: number;
  expenseAmount: number;
  isRevenue: boolean;
  paymentMethod: string;
  operatorName: string | null;
  createdAt: string;
  remark: string | null;
};

type FinanceTransactionDetail = FinanceTransactionItem & {
  checkInNo: string | null;
  checkOutNo: string | null;
  reservationNo: string | null;
  roomTypeName: string | null;
  phone: string | null;
};

type FinanceClientProps = {
  initialOverview: FinanceOverview;
  initialTransactions: FinanceTransactionItem[];
};

type ApiResult<T> = {
  success: boolean;
  data?: T;
  error?: {
    message?: string;
  };
};

type Notice = {
  type: "success" | "error";
  message: string;
} | null;

const paymentMethodOptions: Array<{
  value: PaymentMethodValue | "";
  label: string;
}> = [
  { value: "", label: "全部支付方式" },
  { value: "CASH", label: "现金" },
  { value: "WECHAT", label: "微信" },
  { value: "ALIPAY", label: "支付宝" },
  { value: "BANK_CARD", label: "银行卡" },
  { value: "OTHER", label: "其他" }
];

const businessTypeOptions: Array<{
  value: FinanceBusinessTypeValue | "";
  label: string;
}> = [
  { value: "", label: "全部业务类型" },
  { value: "ROOM_FEE_INCOME", label: "房费收入" },
  { value: "DEPOSIT_COLLECTED", label: "押金收取" },
  { value: "DEPOSIT_REFUNDED", label: "押金退还" },
  { value: "DEPOSIT_DEDUCTION", label: "押金扣款" },
  { value: "DAMAGE_COMPENSATION", label: "损坏赔偿" },
  { value: "EXTRA_CONSUMPTION", label: "额外消费" },
  { value: "RESERVATION_PREPAY", label: "预订预付" },
  { value: "CHECK_IN_DEPOSIT", label: "入住押金（旧）" },
  { value: "CHECK_OUT_SETTLEMENT", label: "退房结算（旧）" },
  { value: "REFUND", label: "退款" },
  { value: "SUPPLEMENT", label: "补收" }
];

const businessTypeLabels: Record<string, string> = Object.fromEntries(
  businessTypeOptions
    .filter((item) => item.value)
    .map((item) => [item.value, item.label])
);

const paymentMethodLabels: Record<string, string> = Object.fromEntries(
  paymentMethodOptions
    .filter((item) => item.value)
    .map((item) => [item.value, item.label])
);

const priceFormatter = new Intl.NumberFormat("zh-CN", {
  style: "currency",
  currency: "CNY"
});

export function FinanceClient({
  initialOverview,
  initialTransactions
}: FinanceClientProps) {
  const [overview, setOverview] = useState(initialOverview);
  const [transactions, setTransactions] = useState(initialTransactions);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodValue | "">("");
  const [businessType, setBusinessType] = useState<FinanceBusinessTypeValue | "">("");
  const [detail, setDetail] = useState<FinanceTransactionDetail | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [detailLoadingId, setDetailLoadingId] = useState<string | null>(null);

  const filteredSummary = useMemo(() => {
    return transactions.reduce(
      (summary, item) => {
        summary.income += item.incomeAmount;
        summary.expense += item.expenseAmount;
        return summary;
      },
      {
        income: 0,
        expense: 0
      }
    );
  }, [transactions]);

  async function loadFinanceData(nextFilters?: {
    startDate?: string;
    endDate?: string;
    paymentMethod?: PaymentMethodValue | "";
    businessType?: FinanceBusinessTypeValue | "";
  }) {
    setIsLoading(true);
    setNotice(null);

    const actualFilters = {
      startDate,
      endDate,
      paymentMethod,
      businessType,
      ...nextFilters
    };

    try {
      const params = new URLSearchParams();

      if (actualFilters.startDate) {
        params.set("startDate", actualFilters.startDate);
      }

      if (actualFilters.endDate) {
        params.set("endDate", actualFilters.endDate);
      }

      if (actualFilters.paymentMethod) {
        params.set("paymentMethod", actualFilters.paymentMethod);
      }

      if (actualFilters.businessType) {
        params.set("businessType", actualFilters.businessType);
      }

      const response = await fetch(`/api/finance?${params.toString()}`, {
        method: "GET",
        cache: "no-store"
      });
      const result = await parseApiResponse<{
        overview: FinanceOverview;
        items: FinanceTransactionItem[];
      }>(response);

      if (!response.ok || !result.success || !result.data) {
        throw new Error(result.error?.message ?? "刷新财务数据失败");
      }

      setOverview(result.data.overview);
      setTransactions(result.data.items);
    } catch (error) {
      setNotice({
        type: "error",
        message: error instanceof Error ? error.message : "刷新财务数据失败"
      });
    } finally {
      setIsLoading(false);
    }
  }

  async function resetFilters() {
    setStartDate("");
    setEndDate("");
    setPaymentMethod("");
    setBusinessType("");
    await loadFinanceData({
      startDate: "",
      endDate: "",
      paymentMethod: "",
      businessType: ""
    });
  }

  async function openDetail(item: FinanceTransactionItem) {
    setDetailLoadingId(item.financeTransactionId);
    setNotice(null);

    try {
      const response = await fetch(
        `/api/finance/${encodeURIComponent(item.financeTransactionId)}`,
        {
          method: "GET",
          cache: "no-store"
        }
      );
      const result = await parseApiResponse<FinanceTransactionDetail>(response);

      if (!response.ok || !result.success || !result.data) {
        throw new Error(result.error?.message ?? "读取流水详情失败");
      }

      setDetail(result.data);
    } catch (error) {
      setNotice({
        type: "error",
        message: error instanceof Error ? error.message : "读取流水详情失败"
      });
    } finally {
      setDetailLoadingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <p className="text-sm font-medium text-primary">财务统计</p>
          <h1 className="mt-2 text-2xl font-semibold tracking-normal text-slate-950">
            收银管理
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            汇总房费收入、押金收退、押金扣款、额外消费、损坏赔偿和预订预付流水。
          </p>
        </div>
        {isLoading ? (
          <div className="flex items-center gap-2 rounded-md border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600 shadow-sm">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            正在刷新财务数据
          </div>
        ) : null}
      </div>

      {notice ? (
        <div
          className={cn(
            "rounded-lg border px-4 py-3 text-sm",
            notice.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
              : "border-destructive/30 bg-destructive/10 text-destructive"
          )}
        >
          {notice.message}
        </div>
      ) : null}

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <MetricCard
          label="今日收入"
          value={priceFormatter.format(overview.todayIncome)}
          helper="不含押金收取和押金退还"
          icon={<TrendingUp className="h-5 w-5" aria-hidden="true" />}
        />
        <MetricCard
          label="本月收入"
          value={priceFormatter.format(overview.monthIncome)}
          helper="按财务流水创建时间"
          icon={<ReceiptText className="h-5 w-5" aria-hidden="true" />}
        />
        <MetricCard
          label="累计收入"
          value={priceFormatter.format(overview.totalIncome)}
          helper="历史流水净额"
          icon={<WalletCards className="h-5 w-5" aria-hidden="true" />}
        />
      </section>

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <MetricCard
          label="押金总额"
          value={priceFormatter.format(overview.depositTotal)}
          helper="累计押金收取"
          icon={<WalletCards className="h-5 w-5" aria-hidden="true" />}
        />
        <MetricCard
          label="已退押金"
          value={priceFormatter.format(overview.refundedDeposit)}
          helper="押金退还流水"
          icon={<TrendingDown className="h-5 w-5" aria-hidden="true" />}
        />
        <MetricCard
          label="押金余额"
          value={priceFormatter.format(overview.unreturnedDeposit)}
          helper="当前在住押金"
          icon={<ReceiptText className="h-5 w-5" aria-hidden="true" />}
        />
      </section>

      <section className="grid gap-4 md:grid-cols-3">
        <MetricCard
          label="经营收入"
          value={priceFormatter.format(overview.checkoutPaidAmount)}
          helper="房费、额外消费和赔偿"
          icon={<ReceiptText className="h-5 w-5" aria-hidden="true" />}
        />
        <MetricCard
          label="押金扣款"
          value={priceFormatter.format(overview.deductedDeposit)}
          helper="从押金中扣除的金额"
          icon={<TrendingDown className="h-5 w-5" aria-hidden="true" />}
        />
        <MetricCard
          label="补收金额"
          value={priceFormatter.format(overview.checkoutSupplementAmount)}
          helper="退房结算补收流水"
          icon={<TrendingUp className="h-5 w-5" aria-hidden="true" />}
        />
      </section>

      <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-2">
          <Filter className="h-4 w-4 text-slate-500" aria-hidden="true" />
          <h2 className="text-base font-semibold tracking-normal text-slate-950">
            流水筛选
          </h2>
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-6">
          <div className="space-y-2">
            <Label htmlFor="financeStartDate">开始日期</Label>
            <Input
              id="financeStartDate"
              type="date"
              value={startDate}
              onChange={(event) => setStartDate(event.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="financeEndDate">结束日期</Label>
            <Input
              id="financeEndDate"
              type="date"
              value={endDate}
              onChange={(event) => setEndDate(event.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="financePaymentMethod">支付方式</Label>
            <select
              id="financePaymentMethod"
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              value={paymentMethod}
              onChange={(event) =>
                setPaymentMethod(event.target.value as PaymentMethodValue | "")
              }
            >
              {paymentMethodOptions.map((option) => (
                <option key={option.value || "all"} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="financeBusinessType">业务类型</Label>
            <select
              id="financeBusinessType"
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              value={businessType}
              onChange={(event) =>
                setBusinessType(event.target.value as FinanceBusinessTypeValue | "")
              }
            >
              {businessTypeOptions.map((option) => (
                <option key={option.value || "all"} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-end gap-2 xl:col-span-2">
            <Button
              type="button"
              className="gap-2"
              onClick={() => loadFinanceData()}
              disabled={isLoading}
            >
              {isLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Filter className="h-4 w-4" aria-hidden="true" />
              )}
              查询
            </Button>
            <Button
              type="button"
              variant="outline"
              className="gap-2"
              onClick={resetFilters}
              disabled={isLoading}
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              重置
            </Button>
          </div>
        </div>
      </section>

      <section className="rounded-lg border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col justify-between gap-3 border-b border-slate-200 px-6 py-4 lg:flex-row lg:items-center">
          <div>
            <h2 className="text-base font-semibold tracking-normal text-slate-950">
              财务流水
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              当前显示 {transactions.length} 条，流入 {priceFormatter.format(filteredSummary.income)}，
              流出 {priceFormatter.format(filteredSummary.expense)}。
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[1240px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-6 py-3 font-medium">流水编号</th>
                <th className="px-6 py-3 font-medium">房间号</th>
                <th className="px-6 py-3 font-medium">客户姓名</th>
                <th className="px-6 py-3 font-medium">业务类型</th>
                <th className="px-6 py-3 text-right font-medium">收入金额</th>
                <th className="px-6 py-3 text-right font-medium">支出金额</th>
                <th className="px-6 py-3 font-medium">支付方式</th>
                <th className="px-6 py-3 font-medium">操作员工</th>
                <th className="px-6 py-3 font-medium">创建时间</th>
                <th className="px-6 py-3 font-medium">备注</th>
                <th className="px-6 py-3 text-right font-medium">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {transactions.map((item) => (
                <tr key={item.financeTransactionId} className="bg-white">
                  <td className="px-6 py-4 font-medium text-slate-950">
                    {item.transactionNo}
                  </td>
                  <td className="px-6 py-4 text-slate-600">{item.roomNo || "-"}</td>
                  <td className="px-6 py-4 text-slate-600">{item.guestName || "-"}</td>
                  <td className="px-6 py-4">
                    <BusinessTypeBadge value={item.businessType} />
                  </td>
                  <td className="px-6 py-4 text-right text-emerald-700">
                    {priceFormatter.format(item.incomeAmount)}
                  </td>
                  <td className="px-6 py-4 text-right text-rose-700">
                    {priceFormatter.format(item.expenseAmount)}
                  </td>
                  <td className="px-6 py-4 text-slate-600">
                    {paymentMethodLabels[item.paymentMethod] ?? item.paymentMethod}
                  </td>
                  <td className="px-6 py-4 text-slate-600">
                    {item.operatorName || "-"}
                  </td>
                  <td className="px-6 py-4 text-slate-600">
                    {formatDateTime(item.createdAt)}
                  </td>
                  <td className="max-w-[220px] truncate px-6 py-4 text-slate-600">
                    {item.remark || "-"}
                  </td>
                  <td className="px-6 py-4 text-right">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="gap-2"
                      onClick={() => openDetail(item)}
                      disabled={detailLoadingId === item.financeTransactionId}
                    >
                      {detailLoadingId === item.financeTransactionId ? (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      )}
                      详情
                    </Button>
                  </td>
                </tr>
              ))}
              {transactions.length === 0 ? (
                <tr>
                  <td className="px-6 py-12 text-center text-slate-500" colSpan={11}>
                    <ReceiptText
                      className="mx-auto h-10 w-10 text-slate-300"
                      aria-hidden="true"
                    />
                    <p className="mt-3 text-sm">暂无财务流水</p>
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>

      {detail ? (
        <section className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 px-4 py-6">
          <div className="w-full max-w-2xl rounded-lg bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-lg font-semibold tracking-normal text-slate-950">
                  流水详情
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {detail.transactionNo}
                </p>
              </div>
              <Button type="button" variant="ghost" size="icon" onClick={() => setDetail(null)}>
                <X className="h-5 w-5" aria-hidden="true" />
              </Button>
            </div>
            <div className="grid gap-4 px-6 py-5 md:grid-cols-2">
              <ReadonlyField label="业务类型" value={businessTypeLabels[detail.businessType] ?? detail.businessType} />
              <ReadonlyField label="支付方式" value={paymentMethodLabels[detail.paymentMethod] ?? detail.paymentMethod} />
              <ReadonlyField label="收入金额" value={priceFormatter.format(detail.incomeAmount)} />
              <ReadonlyField label="支出金额" value={priceFormatter.format(detail.expenseAmount)} />
              <ReadonlyField label="计入营业收入" value={detail.isRevenue ? "是" : "否"} />
              <ReadonlyField label="房间号" value={detail.roomNo || "-"} />
              <ReadonlyField label="房型" value={detail.roomTypeName || "-"} />
              <ReadonlyField label="客户姓名" value={detail.guestName || "-"} />
              <ReadonlyField label="手机号" value={detail.phone || "-"} />
              <ReadonlyField label="入住单号" value={detail.checkInNo || "-"} />
              <ReadonlyField label="退房单号" value={detail.checkOutNo || "-"} />
              <ReadonlyField label="预订单号" value={detail.reservationNo || "-"} />
              <ReadonlyField label="操作员工" value={detail.operatorName || "-"} />
              <ReadonlyField label="创建时间" value={formatDateTime(detail.createdAt)} />
              <div className="md:col-span-2">
                <ReadonlyField label="备注" value={detail.remark || "-"} />
              </div>
            </div>
          </div>
        </section>
      ) : null}
    </div>
  );
}

function MetricCard({
  label,
  value,
  helper,
  icon
}: {
  label: string;
  value: string;
  helper: string;
  icon: ReactNode;
}) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-slate-500">{label}</p>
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

function BusinessTypeBadge({ value }: { value: string }) {
  const isExpense = value === "REFUND" || value === "DEPOSIT_REFUNDED";
  const isNeutral = [
    "CHECK_IN_DEPOSIT",
    "DEPOSIT_COLLECTED",
    "DEPOSIT_DEDUCTION",
    "RESERVATION_PREPAY",
    "SUPPLEMENT"
  ].includes(value);

  return (
    <span
      className={cn(
        "inline-flex rounded-md px-2 py-1 text-xs font-medium ring-1 ring-inset",
        isExpense
          ? "bg-rose-50 text-rose-700 ring-rose-200"
          : isNeutral
            ? "bg-slate-50 text-slate-700 ring-slate-200"
            : "bg-emerald-50 text-emerald-700 ring-emerald-200"
      )}
    >
      {businessTypeLabels[value] ?? value}
    </span>
  );
}

function ReadonlyField({ label, value }: { label: string; value: string }) {
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      <div className="flex min-h-10 items-center rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">
        {value}
      </div>
    </div>
  );
}

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(value));
}

async function parseApiResponse<T>(response: Response): Promise<ApiResult<T>> {
  const responseText = await response.text();

  if (!responseText) {
    return {
      success: false,
      error: {
        message: "服务端没有返回有效响应"
      }
    };
  }

  try {
    return JSON.parse(responseText) as ApiResult<T>;
  } catch {
    return {
      success: false,
      error: {
        message: "服务端返回格式异常"
      }
    };
  }
}
