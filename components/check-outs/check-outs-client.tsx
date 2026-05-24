"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Banknote,
  DoorClosed,
  Loader2,
  LogOut,
  Search,
  X
} from "lucide-react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import {
  checkOutSchema,
  type CheckOutFormValues
} from "@/lib/validations/check-out";
import type { PaymentMethodValue } from "@/lib/validations/finance";

type CheckOutCandidate = {
  checkInId: string;
  checkInNo: string;
  roomId: string;
  roomNo: string;
  roomTypeName: string;
  guestId: string;
  guestName: string;
  phone: string | null;
  checkInAt: string;
  expectedCheckOutAt: string;
  stayDays: number;
  roomFeeAmount: number;
  depositAmount: number;
  guestCount: number;
  remark: string | null;
};

type CheckOutHistory = CheckOutCandidate & {
  checkOutId: string;
  checkOutNo: string;
  actualCheckOutAt: string;
  receivableAmount: number;
  paidAmount: number;
  refundAmount: number;
  supplementAmount: number;
  extraConsumptionAmount: number;
  damageCompensationAmount: number;
  deductionAmount: number;
  depositRefundAmount: number;
  checkOutRemark: string | null;
  createdAt: string;
};

type CheckOutsClientProps = {
  initialActiveCheckIns: CheckOutCandidate[];
  initialHistory: CheckOutHistory[];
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

const priceFormatter = new Intl.NumberFormat("zh-CN", {
  style: "currency",
  currency: "CNY"
});

const paymentMethodOptions: Array<{ value: PaymentMethodValue; label: string }> = [
  { value: "CASH", label: "现金" },
  { value: "WECHAT", label: "微信" },
  { value: "ALIPAY", label: "支付宝" },
  { value: "BANK_CARD", label: "银行卡" },
  { value: "OTHER", label: "其他" }
];

const dateTimeFormatter = new Intl.DateTimeFormat("zh-CN", {
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit"
});

function toDateTimeLocalValue(date: Date) {
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return localDate.toISOString().slice(0, 16);
}

function buildDefaultValues(record?: CheckOutCandidate): CheckOutFormValues {
  return {
    checkInId: record?.checkInId ?? "",
    actualCheckOutAt: toDateTimeLocalValue(new Date()),
    extraConsumptionAmount: 0,
    damageCompensationAmount: 0,
    paymentMethod: "CASH",
    remark: ""
  };
}

export function CheckOutsClient({
  initialActiveCheckIns,
  initialHistory
}: CheckOutsClientProps) {
  const router = useRouter();
  const [activeCheckIns, setActiveCheckIns] = useState(initialActiveCheckIns);
  const [history, setHistory] = useState(initialHistory);
  const [keyword, setKeyword] = useState("");
  const [selectedRecord, setSelectedRecord] = useState<CheckOutCandidate | null>(
    null
  );
  const [notice, setNotice] = useState<Notice>(null);
  const [isReloading, setIsReloading] = useState(false);

  const form = useForm<CheckOutFormValues>({
    resolver: zodResolver(checkOutSchema),
    defaultValues: buildDefaultValues()
  });

  const isSubmitting = form.formState.isSubmitting;
  const extraConsumptionAmount = Number(form.watch("extraConsumptionAmount") || 0);
  const damageCompensationAmount = Number(
    form.watch("damageCompensationAmount") || 0
  );
  const depositAmount = selectedRecord?.depositAmount ?? 0;
  const deductionAmount = Number(
    (extraConsumptionAmount + damageCompensationAmount).toFixed(2)
  );
  const depositRefundAmount = Number(
    Math.max(depositAmount - deductionAmount, 0).toFixed(2)
  );
  const supplementAmount = Number(
    Math.max(deductionAmount - depositAmount, 0).toFixed(2)
  );

  useEffect(() => {
    setActiveCheckIns(initialActiveCheckIns);
  }, [initialActiveCheckIns]);

  useEffect(() => {
    setHistory(initialHistory);
  }, [initialHistory]);

  const filteredActiveCheckIns = useMemo(() => {
    const normalizedKeyword = keyword.trim().toLowerCase();

    if (!normalizedKeyword) {
      return activeCheckIns;
    }

    return activeCheckIns.filter((item) =>
      matchesKeyword(item, normalizedKeyword)
    );
  }, [activeCheckIns, keyword]);

  const filteredHistory = useMemo(() => {
    const normalizedKeyword = keyword.trim().toLowerCase();

    if (!normalizedKeyword) {
      return history;
    }

    return history.filter((item) => matchesKeyword(item, normalizedKeyword));
  }, [history, keyword]);

  const summary = useMemo(() => {
    return {
      activeCount: activeCheckIns.length,
      historyCount: history.length,
      todayIncome: history.reduce((total, item) => {
        const actual = new Date(item.actualCheckOutAt);
        const now = new Date();
        const isToday =
          actual.getFullYear() === now.getFullYear() &&
          actual.getMonth() === now.getMonth() &&
          actual.getDate() === now.getDate();

        return isToday
          ? total + item.extraConsumptionAmount + item.damageCompensationAmount
          : total;
      }, 0),
      dirtyRoomCount: history.length
    };
  }, [activeCheckIns.length, history]);

  function openCheckOutForm(record: CheckOutCandidate) {
    setNotice(null);
    setSelectedRecord(record);
    form.reset(buildDefaultValues(record));
  }

  function closeForm() {
    setSelectedRecord(null);
    form.reset(buildDefaultValues());
  }

  async function reloadCheckOuts() {
    setIsReloading(true);

    try {
      const response = await fetch("/api/check-outs", {
        method: "GET",
        cache: "no-store"
      });
      const result = await parseApiResponse<{
        activeCheckIns: CheckOutCandidate[];
        history: CheckOutHistory[];
      }>(response);

      if (!response.ok || !result.success) {
        throw new Error(result.error?.message ?? "刷新退房数据失败");
      }

      setActiveCheckIns(result.data?.activeCheckIns ?? []);
      setHistory(result.data?.history ?? []);
      router.refresh();
    } finally {
      setIsReloading(false);
    }
  }

  async function onSubmit(values: CheckOutFormValues) {
    setNotice(null);

    const response = await fetch("/api/check-outs", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(values)
    });
    const result = await parseApiResponse<CheckOutHistory>(response);

    if (!response.ok || !result.success) {
      setNotice({
        type: "error",
        message: result.error?.message ?? "办理退房失败"
      });
      return;
    }

    await reloadCheckOuts();
    closeForm();
    setNotice({
      type: "success",
      message: `房间 ${result.data?.roomNo ?? ""} 已退房，房态已转为空脏`
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <p className="text-sm font-medium text-primary">退房管理</p>
          <h1 className="mt-2 text-2xl font-semibold tracking-normal text-slate-950">
            退房结算
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            处理当前在住订单退房结算，并将房间状态转为空脏。
          </p>
        </div>
        <div className="relative w-full lg:w-80">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <Input
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            placeholder="搜索房号、客户、手机号或单号"
            className="pl-9"
          />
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

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <SummaryCard label="待退房" value={`${summary.activeCount} 单`} helper="当前入住中订单" />
        <SummaryCard label="历史退房" value={`${summary.historyCount} 单`} helper="最近 100 条记录" />
        <SummaryCard label="今日收入" value={priceFormatter.format(summary.todayIncome)} helper="按额外消费和赔偿统计" />
        <SummaryCard label="退房转空脏" value={`${summary.dirtyRoomCount} 间`} helper="已退房房间需清洁" />
      </section>

      <section className="rounded-lg border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="text-base font-semibold tracking-normal text-slate-950">
              当前入住中
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              共 {activeCheckIns.length} 条可退房记录，当前显示 {filteredActiveCheckIns.length} 条。
            </p>
          </div>
          {isReloading ? (
            <Loader2 className="h-4 w-4 animate-spin text-slate-400" aria-hidden="true" />
          ) : null}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1080px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-6 py-3 font-medium">入住单号</th>
                <th className="px-6 py-3 font-medium">房间</th>
                <th className="px-6 py-3 font-medium">客户</th>
                <th className="px-6 py-3 font-medium">手机号</th>
                <th className="px-6 py-3 font-medium">入住时间</th>
                <th className="px-6 py-3 font-medium">预计退房</th>
                <th className="px-6 py-3 font-medium">天数</th>
                <th className="px-6 py-3 font-medium">房费</th>
                <th className="px-6 py-3 font-medium">押金</th>
                <th className="px-6 py-3 text-right font-medium">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredActiveCheckIns.map((record) => (
                <tr key={record.checkInId} className="bg-white">
                  <td className="px-6 py-4 font-medium text-slate-950">
                    {record.checkInNo}
                  </td>
                  <td className="px-6 py-4 text-slate-600">
                    <div className="font-medium text-slate-950">{record.roomNo}</div>
                    <div className="mt-1 text-xs text-slate-500">
                      {record.roomTypeName}
                    </div>
                  </td>
                  <td className="px-6 py-4 text-slate-600">{record.guestName}</td>
                  <td className="px-6 py-4 text-slate-600">{record.phone}</td>
                  <td className="px-6 py-4 text-slate-600">
                    {formatDateTime(record.checkInAt)}
                  </td>
                  <td className="px-6 py-4 text-slate-600">
                    {formatDateTime(record.expectedCheckOutAt)}
                  </td>
                  <td className="px-6 py-4 text-slate-600">{record.stayDays} 天</td>
                  <td className="px-6 py-4 text-slate-600">
                    {priceFormatter.format(record.roomFeeAmount)}
                  </td>
                  <td className="px-6 py-4 text-slate-600">
                    {priceFormatter.format(record.depositAmount)}
                  </td>
                  <td className="px-6 py-4 text-right">
                    <Button
                      type="button"
                      size="sm"
                      className="gap-2"
                      onClick={() => openCheckOutForm(record)}
                    >
                      <LogOut className="h-4 w-4" aria-hidden="true" />
                      办理退房
                    </Button>
                  </td>
                </tr>
              ))}
              {filteredActiveCheckIns.length === 0 ? (
                <tr>
                  <td className="px-6 py-12 text-center text-slate-500" colSpan={10}>
                    <DoorClosed
                      className="mx-auto h-10 w-10 text-slate-300"
                      aria-hidden="true"
                    />
                    <p className="mt-3 text-sm">暂无当前入住中订单</p>
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-lg border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-6 py-4">
          <h2 className="text-base font-semibold tracking-normal text-slate-950">
            历史退房记录
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            已退房记录只展示结算结果，不能再次退房。
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1680px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-6 py-3 font-medium">退房单号</th>
                <th className="px-6 py-3 font-medium">房间</th>
                <th className="px-6 py-3 font-medium">客户</th>
                <th className="px-6 py-3 font-medium">入住时间</th>
                <th className="px-6 py-3 font-medium">实际退房</th>
                <th className="px-6 py-3 font-medium">天数</th>
                <th className="px-6 py-3 font-medium">房费</th>
                <th className="px-6 py-3 font-medium">已收押金</th>
                <th className="px-6 py-3 font-medium">额外消费</th>
                <th className="px-6 py-3 font-medium">损坏赔偿</th>
                <th className="px-6 py-3 font-medium">应扣金额</th>
                <th className="px-6 py-3 font-medium">实退押金</th>
                <th className="px-6 py-3 font-medium">补收</th>
                <th className="px-6 py-3 font-medium">备注</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredHistory.map((record) => (
                <tr key={record.checkOutId} className="bg-white">
                  <td className="px-6 py-4 font-medium text-slate-950">
                    {record.checkOutNo}
                  </td>
                  <td className="px-6 py-4 text-slate-600">
                    <div className="font-medium text-slate-950">{record.roomNo}</div>
                    <div className="mt-1 text-xs text-slate-500">
                      {record.roomTypeName}
                    </div>
                  </td>
                  <td className="px-6 py-4 text-slate-600">{record.guestName}</td>
                  <td className="px-6 py-4 text-slate-600">
                    {formatDateTime(record.checkInAt)}
                  </td>
                  <td className="px-6 py-4 text-slate-600">
                    {formatDateTime(record.actualCheckOutAt)}
                  </td>
                  <td className="px-6 py-4 text-slate-600">{record.stayDays} 天</td>
                  <td className="px-6 py-4 text-slate-600">
                    {priceFormatter.format(record.roomFeeAmount)}
                  </td>
                  <td className="px-6 py-4 text-slate-600">
                    {priceFormatter.format(record.depositAmount)}
                  </td>
                  <td className="px-6 py-4 text-slate-600">
                    {priceFormatter.format(record.extraConsumptionAmount)}
                  </td>
                  <td className="px-6 py-4 text-slate-600">
                    {priceFormatter.format(record.damageCompensationAmount)}
                  </td>
                  <td className="px-6 py-4 text-slate-600">
                    {priceFormatter.format(record.deductionAmount)}
                  </td>
                  <td className="px-6 py-4 text-slate-600">
                    {priceFormatter.format(record.depositRefundAmount)}
                  </td>
                  <td className="px-6 py-4 text-slate-600">
                    {priceFormatter.format(record.supplementAmount)}
                  </td>
                  <td className="max-w-[260px] truncate px-6 py-4 text-slate-600">
                    {record.checkOutRemark || "-"}
                  </td>
                </tr>
              ))}
              {filteredHistory.length === 0 ? (
                <tr>
                  <td className="px-6 py-12 text-center text-slate-500" colSpan={14}>
                    <Banknote
                      className="mx-auto h-10 w-10 text-slate-300"
                      aria-hidden="true"
                    />
                    <p className="mt-3 text-sm">暂无历史退房记录</p>
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>

      {selectedRecord ? (
        <section className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 px-4 py-6">
          <div className="max-h-[calc(100vh-48px)] w-full max-w-4xl overflow-y-auto rounded-lg bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-lg font-semibold tracking-normal text-slate-950">
                  办理退房
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  结算完成后入住单会变为已退房，房间会转为空脏。
                </p>
              </div>
              <Button type="button" variant="ghost" size="icon" onClick={closeForm}>
                <X className="h-5 w-5" aria-hidden="true" />
              </Button>
            </div>

            <form className="space-y-6 px-6 py-5" onSubmit={form.handleSubmit(onSubmit)}>
              <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                <ReadonlyField label="房间号" value={selectedRecord.roomNo} />
                <ReadonlyField label="客户姓名" value={selectedRecord.guestName} />
                <ReadonlyField label="手机号" value={selectedRecord.phone || "-"} />
                <ReadonlyField label="入住天数" value={`${selectedRecord.stayDays} 天`} />
                <ReadonlyField label="入住时间" value={formatDateTime(selectedRecord.checkInAt)} />
                <ReadonlyField label="预计退房时间" value={formatDateTime(selectedRecord.expectedCheckOutAt)} />
                <ReadonlyField label="房费" value={priceFormatter.format(selectedRecord.roomFeeAmount)} />
                <ReadonlyField label="已收押金" value={priceFormatter.format(selectedRecord.depositAmount)} />
              </section>

              <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                <div className="space-y-2">
                  <Label htmlFor="actualCheckOutAt">实际退房时间</Label>
                  <Input
                    id="actualCheckOutAt"
                    type="datetime-local"
                    {...form.register("actualCheckOutAt")}
                  />
                  <FieldError message={form.formState.errors.actualCheckOutAt?.message} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="extraConsumptionAmount">额外消费</Label>
                  <Input
                    id="extraConsumptionAmount"
                    type="number"
                    min="0"
                    step="0.01"
                    {...form.register("extraConsumptionAmount")}
                  />
                  <FieldError message={form.formState.errors.extraConsumptionAmount?.message} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="damageCompensationAmount">损坏赔偿</Label>
                  <Input
                    id="damageCompensationAmount"
                    type="number"
                    min="0"
                    step="0.01"
                    {...form.register("damageCompensationAmount")}
                  />
                  <FieldError message={form.formState.errors.damageCompensationAmount?.message} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="paymentMethod">支付方式</Label>
                  <select
                    id="paymentMethod"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    {...form.register("paymentMethod")}
                  >
                    {paymentMethodOptions.map((paymentMethod) => (
                      <option key={paymentMethod.value} value={paymentMethod.value}>
                        {paymentMethod.label}
                      </option>
                    ))}
                  </select>
                  <FieldError message={form.formState.errors.paymentMethod?.message} />
                </div>
              </section>

              <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                <ReadonlyField label="应扣金额" value={priceFormatter.format(deductionAmount)} />
                <ReadonlyField label="应退押金" value={priceFormatter.format(depositRefundAmount)} />
                <ReadonlyField label="实退押金" value={priceFormatter.format(depositRefundAmount)} />
                <div className="space-y-2">
                  <Label>补收金额</Label>
                  <div className="flex h-10 items-center rounded-md border border-slate-200 bg-slate-50 px-3 text-sm text-slate-700">
                    {supplementAmount > 0
                      ? priceFormatter.format(supplementAmount)
                      : "无需补收"}
                  </div>
                </div>
              </section>

              <div className="space-y-2">
                <Label htmlFor="remark">备注</Label>
                <textarea
                  id="remark"
                  rows={4}
                  placeholder="可填写退房结算说明、损耗、补收或退款原因"
                  className="flex w-full resize-none rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  {...form.register("remark")}
                />
                <FieldError message={form.formState.errors.remark?.message} />
              </div>

              <div className="flex justify-end gap-3 border-t border-slate-200 pt-5">
                <Button type="button" variant="outline" onClick={closeForm}>
                  取消
                </Button>
                <Button type="submit" disabled={isSubmitting || isReloading}>
                  {isSubmitting || isReloading ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : null}
                  确认退房
                </Button>
              </div>
            </form>
          </div>
        </section>
      ) : null}
    </div>
  );
}

function SummaryCard({
  label,
  value,
  helper
}: {
  label: string;
  value: string;
  helper: string;
}) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
      <p className="text-sm font-medium text-slate-500">{label}</p>
      <p className="mt-4 text-2xl font-semibold tracking-normal text-slate-950">
        {value}
      </p>
      <p className="mt-2 text-xs text-slate-500">{helper}</p>
    </div>
  );
}

function ReadonlyField({ label, value }: { label: string; value: string }) {
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      <div className="flex h-10 items-center rounded-md border border-slate-200 bg-slate-50 px-3 text-sm text-slate-700">
        {value}
      </div>
    </div>
  );
}

function FieldError({ message }: { message?: string }) {
  if (!message) {
    return null;
  }

  return <p className="text-sm text-destructive">{message}</p>;
}

function formatDateTime(value: string) {
  return dateTimeFormatter.format(new Date(value));
}

function matchesKeyword(record: CheckOutCandidate, keyword: string) {
  return (
    record.roomNo.toLowerCase().includes(keyword) ||
    record.roomTypeName.toLowerCase().includes(keyword) ||
    record.guestName.toLowerCase().includes(keyword) ||
    (record.phone ?? "").toLowerCase().includes(keyword) ||
    record.checkInNo.toLowerCase().includes(keyword)
  );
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
