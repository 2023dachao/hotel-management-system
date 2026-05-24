"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  BedDouble,
  CalendarClock,
  Loader2,
  Plus,
  Search,
  UserRound,
  X
} from "lucide-react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import {
  checkInSchema,
  type CheckInFormValues,
  type GuestGenderValue
} from "@/lib/validations/check-in";
import type { PaymentMethodValue } from "@/lib/validations/finance";

type CheckInListItem = {
  checkInId: string;
  checkInNo: string;
  roomId: string;
  roomNo: string;
  roomTypeName: string;
  guestId: string;
  guestName: string;
  phone: string | null;
  idCardNo: string | null;
  gender: string;
  guestRemark: string | null;
  checkInAt: string;
  expectedCheckOutAt: string;
  stayDays: number;
  depositAmount: number;
  roomFeeAmount: number;
  guestCount: number;
  remark: string | null;
  status: string;
  createdAt: string;
};

type AvailableRoom = {
  roomId: string;
  roomNo: string;
  floor: string | null;
  roomTypeName: string;
  basePrice: number;
  maxOccupancy: number;
};

type CheckInsClientProps = {
  initialCheckIns: CheckInListItem[];
  initialAvailableRooms: AvailableRoom[];
  settings: {
    defaultCheckInTime: string;
    defaultCheckOutTime: string;
    defaultDepositAmount: number;
    enableDeposit: boolean;
  };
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

const genderOptions: Array<{ value: GuestGenderValue; label: string }> = [
  {
    value: "MALE",
    label: "男"
  },
  {
    value: "FEMALE",
    label: "女"
  },
  {
    value: "OTHER",
    label: "其他"
  }
];

const paymentMethodOptions: Array<{ value: PaymentMethodValue; label: string }> = [
  { value: "CASH", label: "现金" },
  { value: "WECHAT", label: "微信" },
  { value: "ALIPAY", label: "支付宝" },
  { value: "BANK_CARD", label: "银行卡" },
  { value: "OTHER", label: "其他" }
];

const priceFormatter = new Intl.NumberFormat("zh-CN", {
  style: "currency",
  currency: "CNY"
});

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

function getTimeParts(value: string, fallback: [number, number]) {
  const [hourText, minuteText] = value.split(":");
  const hour = Number(hourText);
  const minute = Number(minuteText);

  if (
    Number.isInteger(hour) &&
    Number.isInteger(minute) &&
    hour >= 0 &&
    hour <= 23 &&
    minute >= 0 &&
    minute <= 59
  ) {
    return [hour, minute] as const;
  }

  return fallback;
}

function calculateExpectedCheckOutAt(
  checkInAtValue: string,
  stayDays: number,
  defaultCheckOutTime: string
) {
  const checkInAt = new Date(checkInAtValue);
  const baseDate = Number.isNaN(checkInAt.getTime()) ? new Date() : checkInAt;
  const expectedCheckOutAt = new Date(baseDate);
  const [hour, minute] = getTimeParts(defaultCheckOutTime, [12, 0]);

  expectedCheckOutAt.setDate(baseDate.getDate() + Math.max(1, stayDays || 1));
  expectedCheckOutAt.setHours(hour, minute, 0, 0);

  return toDateTimeLocalValue(expectedCheckOutAt);
}

function buildDefaultValues(
  room: AvailableRoom | undefined,
  settings: CheckInsClientProps["settings"]
): CheckInFormValues {
  const now = new Date();
  const [checkInHour, checkInMinute] = getTimeParts(
    settings.defaultCheckInTime,
    [now.getHours(), now.getMinutes()]
  );
  const checkInAt = new Date(now);
  checkInAt.setHours(checkInHour, checkInMinute, 0, 0);
  const checkInAtValue = toDateTimeLocalValue(checkInAt);

  return {
    roomId: room?.roomId ?? "",
    guestName: "",
    phone: "",
    idCardNo: "",
    gender: "MALE",
    guestRemark: "",
    checkInAt: checkInAtValue,
    expectedCheckOutAt: calculateExpectedCheckOutAt(
      checkInAtValue,
      1,
      settings.defaultCheckOutTime
    ),
    stayDays: 1,
    depositAmount: settings.enableDeposit ? settings.defaultDepositAmount : 0,
    paymentMethod: "CASH",
    roomFeeAmount: room?.basePrice ?? 0,
    guestCount: 1,
    remark: ""
  };
}

export function CheckInsClient({
  initialCheckIns,
  initialAvailableRooms,
  settings
}: CheckInsClientProps) {
  const router = useRouter();
  const [checkIns, setCheckIns] = useState(initialCheckIns);
  const [availableRooms, setAvailableRooms] = useState(initialAvailableRooms);
  const [keyword, setKeyword] = useState("");
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [isReloading, setIsReloading] = useState(false);

  const form = useForm<CheckInFormValues>({
    resolver: zodResolver(checkInSchema),
    defaultValues: buildDefaultValues(initialAvailableRooms[0], settings)
  });

  const isSubmitting = form.formState.isSubmitting;

  useEffect(() => {
    setCheckIns(initialCheckIns);
  }, [initialCheckIns]);

  useEffect(() => {
    setAvailableRooms(initialAvailableRooms);
  }, [initialAvailableRooms]);

  const filteredCheckIns = useMemo(() => {
    const normalizedKeyword = keyword.trim().toLowerCase();

    if (!normalizedKeyword) {
      return checkIns;
    }

    return checkIns.filter((checkIn) => {
      return (
        checkIn.roomNo.toLowerCase().includes(normalizedKeyword) ||
        checkIn.roomTypeName.toLowerCase().includes(normalizedKeyword) ||
        checkIn.guestName.toLowerCase().includes(normalizedKeyword) ||
        (checkIn.phone ?? "").toLowerCase().includes(normalizedKeyword) ||
        checkIn.checkInNo.toLowerCase().includes(normalizedKeyword)
      );
    });
  }, [checkIns, keyword]);

  const summary = useMemo(() => {
    const depositAmount = checkIns.reduce(
      (total, item) => total + item.depositAmount,
      0
    );
    const roomFeeAmount = checkIns.reduce(
      (total, item) => total + item.roomFeeAmount,
      0
    );

    return {
      activeCount: checkIns.length,
      availableRoomCount: availableRooms.length,
      guestCount: checkIns.reduce((total, item) => total + item.guestCount, 0),
      depositAmount,
      roomFeeAmount
    };
  }, [availableRooms.length, checkIns]);

  function openCreateForm() {
    setNotice(null);
    form.reset(buildDefaultValues(availableRooms[0], settings));
    setIsFormOpen(true);
  }

  function closeForm() {
    setIsFormOpen(false);
    form.reset(buildDefaultValues(availableRooms[0], settings));
  }

  async function reloadCheckIns() {
    setIsReloading(true);

    try {
      const response = await fetch("/api/check-ins", {
        method: "GET",
        cache: "no-store"
      });
      const result = await parseApiResponse<{
        items: CheckInListItem[];
        availableRooms: AvailableRoom[];
      }>(response);

      if (!response.ok || !result.success) {
        throw new Error(result.error?.message ?? "刷新入住记录失败");
      }

      setCheckIns(result.data?.items ?? []);
      setAvailableRooms(result.data?.availableRooms ?? []);
      router.refresh();
    } finally {
      setIsReloading(false);
    }
  }

  function handleRoomChange(roomId: string) {
    const room = availableRooms.find((item) => item.roomId === roomId);
    const stayDays = Number(form.getValues("stayDays") || 1);

    form.setValue("roomId", roomId, {
      shouldValidate: true
    });

    if (room) {
      form.setValue("roomFeeAmount", Number((room.basePrice * stayDays).toFixed(2)), {
        shouldValidate: true
      });
      form.setValue("guestCount", Math.min(Math.max(1, room.maxOccupancy), 20), {
        shouldValidate: true
      });
    }
  }

  function refreshExpectedCheckOutAt(checkInAtValue: string, stayDays: number) {
    form.setValue(
      "expectedCheckOutAt",
      calculateExpectedCheckOutAt(
        checkInAtValue,
        stayDays,
        settings.defaultCheckOutTime
      ),
      {
        shouldValidate: true
      }
    );
  }

  function handleCheckInAtChange(value: string) {
    form.setValue("checkInAt", value, {
      shouldValidate: true
    });
    refreshExpectedCheckOutAt(value, Number(form.getValues("stayDays") || 1));
  }

  function handleStayDaysChange(value: string) {
    const stayDays = Number(value || 1);
    const roomId = form.getValues("roomId");
    const room = availableRooms.find((item) => item.roomId === roomId);

    form.setValue("stayDays", stayDays, {
      shouldValidate: true
    });
    refreshExpectedCheckOutAt(form.getValues("checkInAt"), stayDays);

    if (room) {
      form.setValue("roomFeeAmount", Number((room.basePrice * stayDays).toFixed(2)), {
        shouldValidate: true
      });
    }
  }

  async function onSubmit(values: CheckInFormValues) {
    setNotice(null);

    const response = await fetch("/api/check-ins", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(values)
    });
    const result = await parseApiResponse<CheckInListItem>(response);

    if (!response.ok || !result.success) {
      setNotice({
        type: "error",
        message: result.error?.message ?? "办理入住失败"
      });
      return;
    }

    await reloadCheckIns();
    closeForm();
    setNotice({
      type: "success",
      message: `房间 ${result.data?.roomNo ?? ""} 已办理入住`
    });
  }

  const hasAvailableRooms = availableRooms.length > 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <p className="text-sm font-medium text-primary">入住管理</p>
          <h1 className="mt-2 text-2xl font-semibold tracking-normal text-slate-950">
            当前入住记录
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            办理散客入住，登记客户证件、押金、房费和预计退房时间。
          </p>
        </div>
        <Button
          type="button"
          className="gap-2"
          onClick={openCreateForm}
          disabled={!hasAvailableRooms}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          办理入住
        </Button>
      </div>

      {!hasAvailableRooms ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          当前没有空净房间可办理入住。请先在房间管理中把房间状态调整为空净。
        </div>
      ) : null}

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

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        <SummaryCard label="当前在住" value={`${summary.activeCount} 单`} helper="状态为入住中" />
        <SummaryCard label="可入住房间" value={`${summary.availableRoomCount} 间`} helper="仅统计空净房" />
        <SummaryCard label="在住人数" value={`${summary.guestCount} 人`} helper="当前入住人数合计" />
        <SummaryCard label="押金合计" value={priceFormatter.format(summary.depositAmount)} helper="当前在住押金" />
        <SummaryCard label="房费合计" value={priceFormatter.format(summary.roomFeeAmount)} helper="当前在住房费" />
      </section>

      <section className="rounded-lg border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-200 px-6 py-4 lg:flex-row lg:items-center">
          <div>
            <div className="flex items-center gap-3">
              <h2 className="text-base font-semibold tracking-normal text-slate-950">
                入住明细
              </h2>
              {isReloading ? (
                <Loader2
                  className="h-4 w-4 animate-spin text-slate-400"
                  aria-hidden="true"
                />
              ) : null}
            </div>
            <p className="mt-1 text-sm text-slate-500">
              共 {checkIns.length} 条当前入住记录，当前显示 {filteredCheckIns.length} 条。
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
              placeholder="搜索房号、客户、手机号或入住单号"
              className="pl-9"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[1180px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-6 py-3 font-medium">入住单号</th>
                <th className="px-6 py-3 font-medium">房间</th>
                <th className="px-6 py-3 font-medium">客户</th>
                <th className="px-6 py-3 font-medium">手机号</th>
                <th className="px-6 py-3 font-medium">入住时间</th>
                <th className="px-6 py-3 font-medium">预计退房</th>
                <th className="px-6 py-3 font-medium">天数</th>
                <th className="px-6 py-3 font-medium">人数</th>
                <th className="px-6 py-3 font-medium">押金</th>
                <th className="px-6 py-3 font-medium">房费</th>
                <th className="px-6 py-3 font-medium">备注</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredCheckIns.map((checkIn) => (
                <tr key={checkIn.checkInId} className="bg-white">
                  <td className="px-6 py-4 font-medium text-slate-950">
                    {checkIn.checkInNo}
                  </td>
                  <td className="px-6 py-4 text-slate-600">
                    <div className="font-medium text-slate-900">{checkIn.roomNo}</div>
                    <div className="mt-1 text-xs text-slate-500">
                      {checkIn.roomTypeName}
                    </div>
                  </td>
                  <td className="px-6 py-4 text-slate-600">{checkIn.guestName}</td>
                  <td className="px-6 py-4 text-slate-600">{checkIn.phone}</td>
                  <td className="px-6 py-4 text-slate-600">
                    {formatDateTime(checkIn.checkInAt)}
                  </td>
                  <td className="px-6 py-4 text-slate-600">
                    {formatDateTime(checkIn.expectedCheckOutAt)}
                  </td>
                  <td className="px-6 py-4 text-slate-600">
                    {checkIn.stayDays} 天
                  </td>
                  <td className="px-6 py-4 text-slate-600">
                    {checkIn.guestCount} 人
                  </td>
                  <td className="px-6 py-4 text-slate-600">
                    {priceFormatter.format(checkIn.depositAmount)}
                  </td>
                  <td className="px-6 py-4 text-slate-600">
                    {priceFormatter.format(checkIn.roomFeeAmount)}
                  </td>
                  <td className="max-w-[240px] truncate px-6 py-4 text-slate-600">
                    {checkIn.remark || "-"}
                  </td>
                </tr>
              ))}
              {filteredCheckIns.length === 0 ? (
                <tr>
                  <td className="px-6 py-12 text-center text-slate-500" colSpan={11}>
                    <BedDouble
                      className="mx-auto h-10 w-10 text-slate-300"
                      aria-hidden="true"
                    />
                    <p className="mt-3 text-sm">暂无当前入住记录</p>
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>

      {isFormOpen ? (
        <section className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 px-4 py-6">
          <div className="max-h-[calc(100vh-48px)] w-full max-w-4xl overflow-y-auto rounded-lg bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-lg font-semibold tracking-normal text-slate-950">
                  办理入住
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  只能选择空净房间，提交成功后房间状态会变为入住中。
                </p>
              </div>
              <Button type="button" variant="ghost" size="icon" onClick={closeForm}>
                <X className="h-5 w-5" aria-hidden="true" />
              </Button>
            </div>

            <form className="space-y-6 px-6 py-5" onSubmit={form.handleSubmit(onSubmit)}>
              <section className="space-y-4">
                <div className="flex items-center gap-2">
                  <UserRound className="h-4 w-4 text-slate-500" aria-hidden="true" />
                  <h3 className="text-sm font-semibold text-slate-950">客户信息</h3>
                </div>
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                  <div className="space-y-2">
                    <Label htmlFor="guestName">姓名</Label>
                    <Input id="guestName" placeholder="例如 张三" {...form.register("guestName")} />
                    <FieldError message={form.formState.errors.guestName?.message} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="phone">手机号</Label>
                    <Input id="phone" placeholder="例如 13800000000" {...form.register("phone")} />
                    <FieldError message={form.formState.errors.phone?.message} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="idCardNo">身份证号</Label>
                    <Input id="idCardNo" placeholder="请输入身份证号" {...form.register("idCardNo")} />
                    <FieldError message={form.formState.errors.idCardNo?.message} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="gender">性别</Label>
                    <select
                      id="gender"
                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      {...form.register("gender")}
                    >
                      {genderOptions.map((gender) => (
                        <option key={gender.value} value={gender.value}>
                          {gender.label}
                        </option>
                      ))}
                    </select>
                    <FieldError message={form.formState.errors.gender?.message} />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="guestRemark">客户备注</Label>
                  <Input
                    id="guestRemark"
                    placeholder="可填写客户偏好、证件补充或联系说明"
                    {...form.register("guestRemark")}
                  />
                  <FieldError message={form.formState.errors.guestRemark?.message} />
                </div>
              </section>

              <section className="space-y-4">
                <div className="flex items-center gap-2">
                  <CalendarClock className="h-4 w-4 text-slate-500" aria-hidden="true" />
                  <h3 className="text-sm font-semibold text-slate-950">入住信息</h3>
                </div>
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                  <div className="space-y-2 xl:col-span-2">
                    <Label htmlFor="roomId">房间</Label>
                    <select
                      id="roomId"
                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      value={form.watch("roomId")}
                      onChange={(event) => handleRoomChange(event.target.value)}
                    >
                      <option value="">请选择空净房间</option>
                      {availableRooms.map((room) => (
                        <option key={room.roomId} value={room.roomId}>
                          {room.roomNo} - {room.roomTypeName}
                          {room.floor ? ` - ${room.floor}` : ""} - {priceFormatter.format(room.basePrice)}
                        </option>
                      ))}
                    </select>
                    <FieldError message={form.formState.errors.roomId?.message} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="checkInAt">入住时间</Label>
                    <Input
                      id="checkInAt"
                      type="datetime-local"
                      value={form.watch("checkInAt")}
                      onChange={(event) => handleCheckInAtChange(event.target.value)}
                    />
                    <FieldError message={form.formState.errors.checkInAt?.message} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="expectedCheckOutAt">预计退房时间</Label>
                    <Input
                      id="expectedCheckOutAt"
                      type="datetime-local"
                      {...form.register("expectedCheckOutAt")}
                    />
                    <FieldError message={form.formState.errors.expectedCheckOutAt?.message} />
                  </div>
                </div>

                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
                  <div className="space-y-2">
                    <Label htmlFor="stayDays">入住天数</Label>
                    <Input
                      id="stayDays"
                      type="number"
                      min="1"
                      step="1"
                      value={form.watch("stayDays")}
                      onChange={(event) => handleStayDaysChange(event.target.value)}
                    />
                    <FieldError message={form.formState.errors.stayDays?.message} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="guestCount">入住人数</Label>
                    <Input id="guestCount" type="number" min="1" step="1" {...form.register("guestCount")} />
                    <FieldError message={form.formState.errors.guestCount?.message} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="depositAmount">押金</Label>
                    <Input id="depositAmount" type="number" min="0" step="0.01" {...form.register("depositAmount")} />
                    <FieldError message={form.formState.errors.depositAmount?.message} />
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
                  <div className="space-y-2">
                    <Label htmlFor="roomFeeAmount">房费</Label>
                    <Input id="roomFeeAmount" type="number" min="0" step="0.01" {...form.register("roomFeeAmount")} />
                    <FieldError message={form.formState.errors.roomFeeAmount?.message} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="remark">入住备注</Label>
                    <Input id="remark" placeholder="可选" {...form.register("remark")} />
                    <FieldError message={form.formState.errors.remark?.message} />
                  </div>
                </div>
              </section>

              <div className="flex justify-end gap-3 border-t border-slate-200 pt-5">
                <Button type="button" variant="outline" onClick={closeForm}>
                  取消
                </Button>
                <Button type="submit" disabled={isSubmitting || isReloading}>
                  {isSubmitting || isReloading ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : null}
                  保存入住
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

function FieldError({ message }: { message?: string }) {
  if (!message) {
    return null;
  }

  return <p className="text-sm text-destructive">{message}</p>;
}

function formatDateTime(value: string) {
  return dateTimeFormatter.format(new Date(value));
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
