"use client";

import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import {
  BarChart3,
  CalendarCheck,
  Download,
  FileSpreadsheet,
  Filter,
  Loader2,
  ReceiptText,
  RotateCcw,
  TrendingUp,
  WalletCards
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import type {
  ReportColumn,
  ReportResult,
  ReportRow
} from "@/lib/reports";
import type {
  ReportPaymentMethod,
  ReportStatus,
  ReportType
} from "@/lib/validations/report";

type ReportTypeOption = {
  value: ReportType;
  label: string;
};

type RoomTypeOption = {
  roomTypeId: string;
  roomTypeName: string;
};

type ReportsClientProps = {
  initialReport: ReportResult | null;
  reportTypeOptions: ReportTypeOption[];
  roomTypes: RoomTypeOption[];
  canExport: boolean;
};

type ApiResult<T> = {
  success: boolean;
  data?: T;
  error?: {
    message?: string;
    fields?: Array<{
      field: string;
      message: string;
    }>;
  };
};

type Notice = {
  type: "success" | "error";
  message: string;
} | null;

const paymentMethodOptions: Array<{
  value: ReportPaymentMethod | "";
  label: string;
}> = [
  { value: "", label: "全部支付方式" },
  { value: "CASH", label: "现金" },
  { value: "WECHAT", label: "微信" },
  { value: "ALIPAY", label: "支付宝" },
  { value: "BANK_CARD", label: "银行卡" },
  { value: "OTHER", label: "其他" }
];

const statusOptions: Array<{
  value: ReportStatus | "";
  label: string;
}> = [
  { value: "", label: "全部订单状态" },
  { value: "ACTIVE", label: "入住中" },
  { value: "CHECKED_OUT", label: "已退房" },
  { value: "CANCELLED", label: "已取消" },
  { value: "PENDING", label: "待入住" },
  { value: "CHECKED_IN", label: "已入住" },
  { value: "NO_SHOW", label: "未到店" }
];

const currencyFormatter = new Intl.NumberFormat("zh-CN", {
  style: "currency",
  currency: "CNY"
});

export function ReportsClient({
  initialReport,
  reportTypeOptions,
  roomTypes,
  canExport
}: ReportsClientProps) {
  const fallbackReportType = reportTypeOptions[0]?.value ?? "daily";
  const [report, setReport] = useState(initialReport);
  const [reportType, setReportType] = useState<ReportType>(
    initialReport?.filters.reportType ?? fallbackReportType
  );
  const [startDate, setStartDate] = useState(
    initialReport?.filters.startDate ?? getMonthStart()
  );
  const [endDate, setEndDate] = useState(
    initialReport?.filters.endDate ?? getToday()
  );
  const [roomTypeId, setRoomTypeId] = useState(
    initialReport?.filters.roomTypeId ?? ""
  );
  const [paymentMethod, setPaymentMethod] = useState<
    ReportPaymentMethod | ""
  >(initialReport?.filters.paymentMethod ?? "");
  const [status, setStatus] = useState<ReportStatus | "">(
    initialReport?.filters.status ?? ""
  );
  const [notice, setNotice] = useState<Notice>(null);
  const [isLoading, setIsLoading] = useState(false);

  const rowCount = report?.rows.length ?? 0;
  const tableWidth = useMemo(() => {
    const columnCount = report?.columns.length ?? 8;
    return Math.max(900, columnCount * 130);
  }, [report?.columns.length]);

  async function loadReport(nextFilters?: Partial<CurrentFilters>) {
    if (reportTypeOptions.length === 0) {
      setNotice({
        type: "error",
        message: "当前账号没有可查看的报表"
      });
      return;
    }

    const actualFilters = getCurrentFilters(nextFilters);
    setIsLoading(true);
    setNotice(null);

    try {
      const response = await fetch(`/api/reports?${buildParams(actualFilters)}`, {
        method: "GET",
        cache: "no-store"
      });
      const result = await parseApiResponse<ReportResult>(response);

      if (!response.ok || !result.success || !result.data) {
        throw new Error(getApiErrorMessage(result));
      }

      setReport(result.data);
      setStartDate(result.data.filters.startDate);
      setEndDate(result.data.filters.endDate);
      setNotice({
        type: "success",
        message: "报表数据已刷新"
      });
    } catch (error) {
      setNotice({
        type: "error",
        message: error instanceof Error ? error.message : "报表数据刷新失败"
      });
    } finally {
      setIsLoading(false);
    }
  }

  async function resetFilters() {
    const resetReportType = reportTypeOptions[0]?.value ?? "daily";
    const resetStartDate =
      resetReportType === "daily" ? getToday() : getMonthStart();
    const nextFilters: CurrentFilters = {
      reportType: resetReportType,
      startDate: resetStartDate,
      endDate: getToday(),
      roomTypeId: "",
      paymentMethod: "",
      status: ""
    };

    setReportType(nextFilters.reportType);
    setStartDate(nextFilters.startDate);
    setEndDate(nextFilters.endDate);
    setRoomTypeId(nextFilters.roomTypeId);
    setPaymentMethod(nextFilters.paymentMethod);
    setStatus(nextFilters.status);
    await loadReport(nextFilters);
  }

  function exportExcel() {
    if (!report || !canExport) {
      return;
    }

    window.location.href = `/api/reports/export?${buildParams(getCurrentFilters())}`;
  }

  function getCurrentFilters(nextFilters?: Partial<CurrentFilters>) {
    return {
      reportType,
      startDate,
      endDate,
      roomTypeId,
      paymentMethod,
      status,
      ...nextFilters
    };
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <p className="text-sm font-medium text-primary">报表中心</p>
          <h1 className="mt-2 text-2xl font-semibold tracking-normal text-slate-950">
            经营报表与导出
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            当前数据按登录员工所属酒店统计，押金收取单独列示，不计入营业收入。
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            className="gap-2"
            onClick={exportExcel}
            disabled={!report || !canExport || isLoading}
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            导出 Excel
          </Button>
          {isLoading ? (
            <div className="flex items-center gap-2 rounded-md border border-slate-200 bg-white px-4 py-2 text-sm text-slate-600 shadow-sm">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              正在刷新
            </div>
          ) : null}
        </div>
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

      {report ? (
        <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <SummaryCard
            label="总收入"
            value={currencyFormatter.format(report.summary.totalRevenue)}
            helper="不含押金收取"
            icon={<TrendingUp className="h-5 w-5" aria-hidden="true" />}
          />
          <SummaryCard
            label="入住数"
            value={report.summary.checkInCount.toString()}
            helper="按入住时间统计"
            icon={<CalendarCheck className="h-5 w-5" aria-hidden="true" />}
          />
          <SummaryCard
            label="退房数"
            value={report.summary.checkOutCount.toString()}
            helper="按实际退房时间统计"
            icon={<ReceiptText className="h-5 w-5" aria-hidden="true" />}
          />
          <SummaryCard
            label="预订数"
            value={report.summary.reservationCount.toString()}
            helper="按创建时间统计"
            icon={<FileSpreadsheet className="h-5 w-5" aria-hidden="true" />}
          />
          <SummaryCard
            label="入住率"
            value={`${report.summary.occupancyRate.toFixed(2)}%`}
            helper="已住房间 / 可用房间"
            icon={<BarChart3 className="h-5 w-5" aria-hidden="true" />}
          />
          <SummaryCard
            label="押金余额"
            value={currencyFormatter.format(report.summary.depositBalance)}
            helper="当前在住押金"
            icon={<WalletCards className="h-5 w-5" aria-hidden="true" />}
          />
          <SummaryCard
            label="退款金额"
            value={currencyFormatter.format(report.summary.refundAmount)}
            helper="押金退还与退款流水"
            icon={<ReceiptText className="h-5 w-5" aria-hidden="true" />}
          />
          <SummaryCard
            label="补收金额"
            value={currencyFormatter.format(report.summary.supplementAmount)}
            helper="退房补收流水"
            icon={<TrendingUp className="h-5 w-5" aria-hidden="true" />}
          />
        </section>
      ) : null}

      <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-2">
          <Filter className="h-4 w-4 text-slate-500" aria-hidden="true" />
          <h2 className="text-base font-semibold tracking-normal text-slate-950">
            筛选条件
          </h2>
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-6">
          <div className="space-y-2">
            <Label htmlFor="reportType">报表类型</Label>
            <select
              id="reportType"
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              value={reportType}
              onChange={(event) => setReportType(event.target.value as ReportType)}
            >
              {reportTypeOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="reportStartDate">开始日期</Label>
            <Input
              id="reportStartDate"
              type="date"
              value={startDate}
              onChange={(event) => setStartDate(event.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="reportEndDate">结束日期</Label>
            <Input
              id="reportEndDate"
              type="date"
              value={endDate}
              onChange={(event) => setEndDate(event.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="reportRoomType">房型</Label>
            <select
              id="reportRoomType"
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              value={roomTypeId}
              onChange={(event) => setRoomTypeId(event.target.value)}
            >
              <option value="">全部房型</option>
              {roomTypes.map((roomType) => (
                <option key={roomType.roomTypeId} value={roomType.roomTypeId}>
                  {roomType.roomTypeName}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="reportPaymentMethod">支付方式</Label>
            <select
              id="reportPaymentMethod"
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              value={paymentMethod}
              onChange={(event) =>
                setPaymentMethod(event.target.value as ReportPaymentMethod | "")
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
            <Label htmlFor="reportStatus">订单状态</Label>
            <select
              id="reportStatus"
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              value={status}
              onChange={(event) =>
                setStatus(event.target.value as ReportStatus | "")
              }
            >
              {statusOptions.map((option) => (
                <option key={option.value || "all"} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button
            type="button"
            className="gap-2"
            onClick={() => loadReport()}
            disabled={isLoading || reportTypeOptions.length === 0}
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
            disabled={isLoading || reportTypeOptions.length === 0}
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            重置
          </Button>
        </div>
      </section>

      <section className="rounded-lg border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col justify-between gap-3 border-b border-slate-200 px-6 py-4 lg:flex-row lg:items-center">
          <div>
            <h2 className="text-base font-semibold tracking-normal text-slate-950">
              {report?.title ?? "报表数据"}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              当前显示 {rowCount} 条，最多返回 1000 条明细。
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table
            className="w-full text-left text-sm"
            style={{
              minWidth: tableWidth
            }}
          >
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                {report?.columns.map((column) => (
                  <th
                    key={column.key}
                    className={cn(
                      "px-6 py-3 font-medium",
                      isNumericColumn(column) && "text-right"
                    )}
                  >
                    {column.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {report?.rows.map((row, index) => (
                <tr key={getRowKey(row, index)} className="bg-white">
                  {report.columns.map((column) => (
                    <td
                      key={column.key}
                      className={cn(
                        "px-6 py-4 text-slate-600",
                        isNumericColumn(column) && "text-right tabular-nums"
                      )}
                    >
                      {formatValue(row, column)}
                    </td>
                  ))}
                </tr>
              ))}
              {!report || report.rows.length === 0 ? (
                <tr>
                  <td
                    className="px-6 py-12 text-center text-slate-500"
                    colSpan={Math.max(report?.columns.length ?? 1, 1)}
                  >
                    <FileSpreadsheet
                      className="mx-auto h-10 w-10 text-slate-300"
                      aria-hidden="true"
                    />
                    <p className="mt-3 text-sm">暂无报表数据</p>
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

type CurrentFilters = {
  reportType: ReportType;
  startDate: string;
  endDate: string;
  roomTypeId: string;
  paymentMethod: ReportPaymentMethod | "";
  status: ReportStatus | "";
};

function SummaryCard({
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

function buildParams(filters: CurrentFilters) {
  const params = new URLSearchParams();

  params.set("reportType", filters.reportType);

  if (filters.startDate) {
    params.set("startDate", filters.startDate);
  }

  if (filters.endDate) {
    params.set("endDate", filters.endDate);
  }

  if (filters.roomTypeId) {
    params.set("roomTypeId", filters.roomTypeId);
  }

  if (filters.paymentMethod) {
    params.set("paymentMethod", filters.paymentMethod);
  }

  if (filters.status) {
    params.set("status", filters.status);
  }

  return params.toString();
}

function formatValue(row: ReportRow, column: ReportColumn) {
  const value = row[column.key];

  if (value === null || value === undefined || value === "") {
    return "-";
  }

  if (column.type === "currency") {
    return currencyFormatter.format(Number(value));
  }

  if (column.type === "percent") {
    return `${Number(value).toFixed(2)}%`;
  }

  return String(value);
}

function isNumericColumn(column: ReportColumn) {
  return ["number", "currency", "percent"].includes(column.type ?? "");
}

function getRowKey(row: ReportRow, index: number) {
  const key =
    row.reportDate ??
    row.transactionNo ??
    row.checkInNo ??
    row.checkOutNo ??
    row.reservationNo ??
    row.guestName ??
    row.roomTypeName ??
    index;

  return String(key);
}

function getToday() {
  return toDateInput(new Date());
}

function getMonthStart() {
  const now = new Date();
  return toDateInput(new Date(now.getFullYear(), now.getMonth(), 1));
}

function toDateInput(date: Date) {
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return localDate.toISOString().slice(0, 10);
}

function getApiErrorMessage<T>(result: ApiResult<T>) {
  const fieldMessage = result.error?.fields?.[0]?.message;
  return fieldMessage ?? result.error?.message ?? "报表请求失败";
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
