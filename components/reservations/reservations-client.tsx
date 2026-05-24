"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  CalendarDays,
  Edit,
  Loader2,
  Plus,
  Search,
  UserCheck,
  X,
  XCircle
} from "lucide-react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import {
  reservationSchema,
  type ReservationFormValues,
  type ReservationSourceValue
} from "@/lib/validations/reservation";
import type { PaymentMethodValue } from "@/lib/validations/finance";

type ReservationItem = {
  reservationId: string;
  reservationNo: string;
  guestId: string;
  guestName: string;
  phone: string | null;
  idCardNo: string | null;
  roomTypeId: string;
  roomTypeName: string;
  roomId: string | null;
  roomNo: string | null;
  expectedCheckInDate: string;
  expectedCheckOutDate: string;
  stayDays: number;
  guestCount: number;
  source: string;
  prepaidAmount: number;
  status: string;
  remark: string | null;
  createdAt: string;
  updatedAt: string;
};

type RoomTypeOption = {
  roomTypeId: string;
  roomTypeName: string;
  basePrice: number;
  maxOccupancy: number;
};

type RoomOption = {
  roomId: string;
  roomNo: string;
  roomTypeId: string;
  roomTypeName: string;
  floor: string | null;
  status: string;
};

type ReservationsClientProps = {
  initialReservations: ReservationItem[];
  roomTypes: RoomTypeOption[];
  rooms: RoomOption[];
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

const sourceOptions: Array<{ value: ReservationSourceValue; label: string }> = [
  { value: "WALK_IN", label: "散客" },
  { value: "PHONE", label: "电话" },
  { value: "WECHAT", label: "微信" },
  { value: "MEITUAN", label: "美团" },
  { value: "CTRIP", label: "携程" },
  { value: "DOUYIN", label: "抖音" }
];

const paymentMethodOptions: Array<{ value: PaymentMethodValue; label: string }> = [
  { value: "CASH", label: "现金" },
  { value: "WECHAT", label: "微信" },
  { value: "ALIPAY", label: "支付宝" },
  { value: "BANK_CARD", label: "银行卡" },
  { value: "OTHER", label: "其他" }
];

const statusOptions: Record<string, { label: string; className: string }> = {
  PENDING: {
    label: "待入住",
    className: "bg-amber-50 text-amber-700 ring-amber-200"
  },
  CHECKED_IN: {
    label: "已入住",
    className: "bg-blue-50 text-blue-700 ring-blue-200"
  },
  CANCELLED: {
    label: "已取消",
    className: "bg-slate-100 text-slate-700 ring-slate-200"
  },
  NO_SHOW: {
    label: "未到店",
    className: "bg-rose-50 text-rose-700 ring-rose-200"
  }
};

const priceFormatter = new Intl.NumberFormat("zh-CN", {
  style: "currency",
  currency: "CNY"
});

function toDateInputValue(date: Date) {
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return localDate.toISOString().slice(0, 10);
}

function getTomorrow() {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  return date;
}

function buildDefaultValues(roomType?: RoomTypeOption): ReservationFormValues {
  return {
    guestName: "",
    phone: "",
    idCardNo: "",
    roomTypeId: roomType?.roomTypeId ?? "",
    roomId: "",
    expectedCheckInDate: toDateInputValue(new Date()),
    expectedCheckOutDate: toDateInputValue(getTomorrow()),
    stayDays: 1,
    guestCount: 1,
    source: "WALK_IN",
    prepaidAmount: 0,
    paymentMethod: "CASH",
    remark: ""
  };
}

export function ReservationsClient({
  initialReservations,
  roomTypes,
  rooms
}: ReservationsClientProps) {
  const router = useRouter();
  const [reservations, setReservations] = useState(initialReservations);
  const [allRooms, setAllRooms] = useState(rooms);
  const [keyword, setKeyword] = useState("");
  const [editingReservation, setEditingReservation] =
    useState<ReservationItem | null>(null);
  const [convertReservation, setConvertReservation] =
    useState<ReservationItem | null>(null);
  const [convertRoomId, setConvertRoomId] = useState("");
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [isReloading, setIsReloading] = useState(false);
  const [actionReservationId, setActionReservationId] = useState<string | null>(
    null
  );

  const form = useForm<ReservationFormValues>({
    resolver: zodResolver(reservationSchema),
    defaultValues: buildDefaultValues(roomTypes[0])
  });

  const isSubmitting = form.formState.isSubmitting;
  const selectedRoomTypeId = form.watch("roomTypeId");
  const filteredRoomOptions = useMemo(() => {
    return allRooms.filter((room) => room.roomTypeId === selectedRoomTypeId);
  }, [allRooms, selectedRoomTypeId]);

  const filteredReservations = useMemo(() => {
    const normalizedKeyword = keyword.trim().toLowerCase();

    if (!normalizedKeyword) {
      return reservations;
    }

    return reservations.filter((reservation) => {
      return (
        reservation.reservationNo.toLowerCase().includes(normalizedKeyword) ||
        reservation.guestName.toLowerCase().includes(normalizedKeyword) ||
        (reservation.phone ?? "").toLowerCase().includes(normalizedKeyword) ||
        reservation.roomTypeName.toLowerCase().includes(normalizedKeyword) ||
        (reservation.roomNo ?? "").toLowerCase().includes(normalizedKeyword)
      );
    });
  }, [keyword, reservations]);

  const summary = useMemo(() => {
    return {
      total: reservations.length,
      pending: reservations.filter((item) => item.status === "PENDING").length,
      checkedIn: reservations.filter((item) => item.status === "CHECKED_IN").length,
      cancelled: reservations.filter((item) => item.status === "CANCELLED").length
    };
  }, [reservations]);

  const convertRoomOptions = useMemo(() => {
    if (!convertReservation) {
      return [];
    }

    return allRooms.filter(
      (room) =>
        room.roomTypeId === convertReservation.roomTypeId &&
        room.status === "vacant_clean"
    );
  }, [allRooms, convertReservation]);

  function openCreateForm() {
    setEditingReservation(null);
    setNotice(null);
    form.reset(buildDefaultValues(roomTypes[0]));
    setIsFormOpen(true);
  }

  function openEditForm(reservation: ReservationItem) {
    setEditingReservation(reservation);
    setNotice(null);
    form.reset({
      guestName: reservation.guestName,
      phone: reservation.phone ?? "",
      idCardNo: reservation.idCardNo ?? "",
      roomTypeId: reservation.roomTypeId,
      roomId: reservation.roomId ?? "",
      expectedCheckInDate: reservation.expectedCheckInDate,
      expectedCheckOutDate: reservation.expectedCheckOutDate,
      stayDays: reservation.stayDays,
      guestCount: reservation.guestCount,
      source: reservation.source as ReservationSourceValue,
      prepaidAmount: reservation.prepaidAmount,
      paymentMethod: "CASH",
      remark: reservation.remark ?? ""
    });
    setIsFormOpen(true);
  }

  function closeForm() {
    setEditingReservation(null);
    setIsFormOpen(false);
    form.reset(buildDefaultValues(roomTypes[0]));
  }

  function openConvertForm(reservation: ReservationItem) {
    setNotice(null);
    setConvertReservation(reservation);
    setConvertRoomId(reservation.roomId ?? "");
  }

  function closeConvertForm() {
    setConvertReservation(null);
    setConvertRoomId("");
  }

  async function reloadReservations() {
    setIsReloading(true);

    try {
      const response = await fetch("/api/reservations", {
        method: "GET",
        cache: "no-store"
      });
      const result = await parseApiResponse<{
        items: ReservationItem[];
        rooms: RoomOption[];
      }>(response);

      if (!response.ok || !result.success) {
        throw new Error(result.error?.message ?? "刷新预订数据失败");
      }

      setReservations(result.data?.items ?? []);
      setAllRooms(result.data?.rooms ?? []);
      router.refresh();
    } finally {
      setIsReloading(false);
    }
  }

  async function onSubmit(values: ReservationFormValues) {
    setNotice(null);

    const isEditing = Boolean(editingReservation);
    const response = await fetch("/api/reservations", {
      method: isEditing ? "PATCH" : "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(
        isEditing
          ? {
              ...values,
              reservationId: editingReservation?.reservationId
            }
          : values
      )
    });
    const result = await parseApiResponse<ReservationItem>(response);

    if (!response.ok || !result.success) {
      setNotice({
        type: "error",
        message: result.error?.message ?? "保存预订失败"
      });
      return;
    }

    await reloadReservations();
    closeForm();
    setNotice({
      type: "success",
      message: isEditing ? "预订已更新" : "预订已新增"
    });
  }

  async function handleCancel(reservation: ReservationItem) {
    const confirmed = window.confirm(
      `确认取消预订 ${reservation.reservationNo}？取消后不能转入住。`
    );

    if (!confirmed) {
      return;
    }

    setActionReservationId(reservation.reservationId);
    setNotice(null);

    try {
      const response = await fetch("/api/reservations", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          reservationId: reservation.reservationId,
          action: "cancel"
        })
      });
      const result = await parseApiResponse<ReservationItem>(response);

      if (!response.ok || !result.success) {
        setNotice({
          type: "error",
          message: result.error?.message ?? "取消预订失败"
        });
        return;
      }

      await reloadReservations();
      setNotice({
        type: "success",
        message: "预订已取消"
      });
    } finally {
      setActionReservationId(null);
    }
  }

  async function handleConvert() {
    if (!convertReservation) {
      return;
    }

    setActionReservationId(convertReservation.reservationId);
    setNotice(null);

    try {
      const response = await fetch("/api/reservations", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          reservationId: convertReservation.reservationId,
          action: "checkIn",
          roomId: convertRoomId || undefined
        })
      });
      const result = await parseApiResponse<ReservationItem>(response);

      if (!response.ok || !result.success) {
        setNotice({
          type: "error",
          message: result.error?.message ?? "预订转入住失败"
        });
        return;
      }

      await reloadReservations();
      closeConvertForm();
      setNotice({
        type: "success",
        message: "预订已转为入住"
      });
    } finally {
      setActionReservationId(null);
    }
  }

  const hasRoomTypes = roomTypes.length > 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <p className="text-sm font-medium text-primary">预订管理</p>
          <h1 className="mt-2 text-2xl font-semibold tracking-normal text-slate-950">
            预订列表
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            管理散客预订、指定房间、预付金额、取消预订和预订转入住。
          </p>
        </div>
        <Button
          type="button"
          className="gap-2"
          onClick={openCreateForm}
          disabled={!hasRoomTypes}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          新增预订
        </Button>
      </div>

      {!hasRoomTypes ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          当前没有启用房型，无法创建预订。请先在房型管理中维护房型。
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

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <SummaryCard label="全部预订" value={`${summary.total} 单`} helper="当前系统预订数" />
        <SummaryCard label="待入住" value={`${summary.pending} 单`} helper="可编辑、取消或转入住" />
        <SummaryCard label="已入住" value={`${summary.checkedIn} 单`} helper="已生成入住记录" />
        <SummaryCard label="已取消" value={`${summary.cancelled} 单`} helper="不再占用房间" />
      </section>

      <section className="rounded-lg border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-200 px-6 py-4 lg:flex-row lg:items-center">
          <div>
            <div className="flex items-center gap-3">
              <h2 className="text-base font-semibold tracking-normal text-slate-950">
                预订明细
              </h2>
              {isReloading ? (
                <Loader2
                  className="h-4 w-4 animate-spin text-slate-400"
                  aria-hidden="true"
                />
              ) : null}
            </div>
            <p className="mt-1 text-sm text-slate-500">
              共 {reservations.length} 条预订，当前显示 {filteredReservations.length} 条。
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
              placeholder="搜索单号、客户、手机号、房型或房号"
              className="pl-9"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[1320px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-6 py-3 font-medium">预订单号</th>
                <th className="px-6 py-3 font-medium">客户</th>
                <th className="px-6 py-3 font-medium">房型/房间</th>
                <th className="px-6 py-3 font-medium">预计入住</th>
                <th className="px-6 py-3 font-medium">预计退房</th>
                <th className="px-6 py-3 font-medium">天数</th>
                <th className="px-6 py-3 font-medium">人数</th>
                <th className="px-6 py-3 font-medium">来源</th>
                <th className="px-6 py-3 font-medium">预付</th>
                <th className="px-6 py-3 font-medium">状态</th>
                <th className="px-6 py-3 text-right font-medium">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredReservations.map((reservation) => {
                const isPending = reservation.status === "PENDING";

                return (
                  <tr key={reservation.reservationId} className="bg-white">
                    <td className="px-6 py-4 font-medium text-slate-950">
                      {reservation.reservationNo}
                    </td>
                    <td className="px-6 py-4 text-slate-600">
                      <div className="font-medium text-slate-900">
                        {reservation.guestName}
                      </div>
                      <div className="mt-1 text-xs text-slate-500">
                        {reservation.phone}
                      </div>
                    </td>
                    <td className="px-6 py-4 text-slate-600">
                      <div>{reservation.roomTypeName}</div>
                      <div className="mt-1 text-xs text-slate-500">
                        {reservation.roomNo || "暂不分配房间"}
                      </div>
                    </td>
                    <td className="px-6 py-4 text-slate-600">
                      {reservation.expectedCheckInDate}
                    </td>
                    <td className="px-6 py-4 text-slate-600">
                      {reservation.expectedCheckOutDate}
                    </td>
                    <td className="px-6 py-4 text-slate-600">
                      {reservation.stayDays} 天
                    </td>
                    <td className="px-6 py-4 text-slate-600">
                      {reservation.guestCount} 人
                    </td>
                    <td className="px-6 py-4 text-slate-600">
                      {getSourceLabel(reservation.source)}
                    </td>
                    <td className="px-6 py-4 text-slate-600">
                      {priceFormatter.format(reservation.prepaidAmount)}
                    </td>
                    <td className="px-6 py-4">
                      <StatusBadge status={reservation.status} />
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex justify-end gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="gap-2"
                          onClick={() => openEditForm(reservation)}
                          disabled={!isPending}
                        >
                          <Edit className="h-4 w-4" aria-hidden="true" />
                          编辑
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="gap-2"
                          onClick={() => openConvertForm(reservation)}
                          disabled={!isPending || actionReservationId === reservation.reservationId}
                        >
                          <UserCheck className="h-4 w-4" aria-hidden="true" />
                          转入住
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="gap-2 text-destructive hover:text-destructive"
                          onClick={() => handleCancel(reservation)}
                          disabled={!isPending || actionReservationId === reservation.reservationId}
                        >
                          <XCircle className="h-4 w-4" aria-hidden="true" />
                          取消
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filteredReservations.length === 0 ? (
                <tr>
                  <td className="px-6 py-12 text-center text-slate-500" colSpan={11}>
                    <CalendarDays
                      className="mx-auto h-10 w-10 text-slate-300"
                      aria-hidden="true"
                    />
                    <p className="mt-3 text-sm">暂无预订数据</p>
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
                  {editingReservation ? "编辑预订" : "新增预订"}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  可暂不分配房间；如果指定房间，系统会校验预订日期冲突。
                </p>
              </div>
              <Button type="button" variant="ghost" size="icon" onClick={closeForm}>
                <X className="h-5 w-5" aria-hidden="true" />
              </Button>
            </div>

            <form className="space-y-6 px-6 py-5" onSubmit={form.handleSubmit(onSubmit)}>
              <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                <FormField label="客户姓名" error={form.formState.errors.guestName?.message}>
                  <Input placeholder="例如 张三" {...form.register("guestName")} />
                </FormField>
                <FormField label="手机号" error={form.formState.errors.phone?.message}>
                  <Input placeholder="例如 13800000000" {...form.register("phone")} />
                </FormField>
                <FormField label="身份证号" error={form.formState.errors.idCardNo?.message}>
                  <Input placeholder="请输入身份证号" {...form.register("idCardNo")} />
                </FormField>
              </section>

              <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                <FormField label="预订房型" error={form.formState.errors.roomTypeId?.message}>
                  <select
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    {...form.register("roomTypeId")}
                    onChange={(event) => {
                      form.setValue("roomTypeId", event.target.value, {
                        shouldValidate: true
                      });
                      form.setValue("roomId", "");
                    }}
                  >
                    <option value="">请选择房型</option>
                    {roomTypes.map((roomType) => (
                      <option key={roomType.roomTypeId} value={roomType.roomTypeId}>
                        {roomType.roomTypeName}
                      </option>
                    ))}
                  </select>
                </FormField>

                <FormField label="预订房间" error={form.formState.errors.roomId?.message}>
                  <select
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    {...form.register("roomId")}
                  >
                    <option value="">暂不分配房间</option>
                    {filteredRoomOptions.map((room) => (
                      <option key={room.roomId} value={room.roomId}>
                        {room.roomNo}
                        {room.floor ? ` - ${room.floor}` : ""} - {getRoomStatusLabel(room.status)}
                      </option>
                    ))}
                  </select>
                </FormField>

                <FormField
                  label="预计入住日期"
                  error={form.formState.errors.expectedCheckInDate?.message}
                >
                  <Input type="date" {...form.register("expectedCheckInDate")} />
                </FormField>

                <FormField
                  label="预计退房日期"
                  error={form.formState.errors.expectedCheckOutDate?.message}
                >
                  <Input type="date" {...form.register("expectedCheckOutDate")} />
                </FormField>
              </section>

              <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
                <FormField label="入住天数" error={form.formState.errors.stayDays?.message}>
                  <Input type="number" min="1" step="1" {...form.register("stayDays")} />
                </FormField>
                <FormField label="预订人数" error={form.formState.errors.guestCount?.message}>
                  <Input type="number" min="1" step="1" {...form.register("guestCount")} />
                </FormField>
                <FormField label="预订来源" error={form.formState.errors.source?.message}>
                  <select
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    {...form.register("source")}
                  >
                    {sourceOptions.map((source) => (
                      <option key={source.value} value={source.value}>
                        {source.label}
                      </option>
                    ))}
                  </select>
                </FormField>
                <FormField label="预付金额" error={form.formState.errors.prepaidAmount?.message}>
                  <Input type="number" min="0" step="0.01" {...form.register("prepaidAmount")} />
                </FormField>
                <FormField label="支付方式" error={form.formState.errors.paymentMethod?.message}>
                  <select
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    {...form.register("paymentMethod")}
                  >
                    {paymentMethodOptions.map((paymentMethod) => (
                      <option key={paymentMethod.value} value={paymentMethod.value}>
                        {paymentMethod.label}
                      </option>
                    ))}
                  </select>
                </FormField>
                <FormField label="备注" error={form.formState.errors.remark?.message}>
                  <Input placeholder="可选" {...form.register("remark")} />
                </FormField>
              </section>

              <div className="flex justify-end gap-3 border-t border-slate-200 pt-5">
                <Button type="button" variant="outline" onClick={closeForm}>
                  取消
                </Button>
                <Button type="submit" disabled={isSubmitting || isReloading}>
                  {isSubmitting || isReloading ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : null}
                  保存
                </Button>
              </div>
            </form>
          </div>
        </section>
      ) : null}

      {convertReservation ? (
        <section className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 px-4 py-6">
          <div className="w-full max-w-xl rounded-lg bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-lg font-semibold tracking-normal text-slate-950">
                  预订转入住
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  转入住成功后会生成入住记录，房间状态变为入住中。
                </p>
              </div>
              <Button type="button" variant="ghost" size="icon" onClick={closeConvertForm}>
                <X className="h-5 w-5" aria-hidden="true" />
              </Button>
            </div>
            <div className="space-y-4 px-6 py-5">
              <ReadonlyField label="客户姓名" value={convertReservation.guestName} />
              <ReadonlyField label="房型" value={convertReservation.roomTypeName} />
              <ReadonlyField
                label="日期"
                value={`${convertReservation.expectedCheckInDate} 至 ${convertReservation.expectedCheckOutDate}`}
              />

              {convertReservation.roomId ? (
                <ReadonlyField label="房间" value={convertReservation.roomNo ?? "-"} />
              ) : (
                <div className="space-y-2">
                  <Label htmlFor="convertRoomId">选择空净房间</Label>
                  <select
                    id="convertRoomId"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    value={convertRoomId}
                    onChange={(event) => setConvertRoomId(event.target.value)}
                  >
                    <option value="">请选择房间</option>
                    {convertRoomOptions.map((room) => (
                      <option key={room.roomId} value={room.roomId}>
                        {room.roomNo}
                        {room.floor ? ` - ${room.floor}` : ""}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="flex justify-end gap-3 border-t border-slate-200 pt-5">
                <Button type="button" variant="outline" onClick={closeConvertForm}>
                  取消
                </Button>
                <Button
                  type="button"
                  onClick={handleConvert}
                  disabled={
                    actionReservationId === convertReservation.reservationId ||
                    (!convertReservation.roomId && !convertRoomId)
                  }
                >
                  {actionReservationId === convertReservation.reservationId ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : null}
                  确认转入住
                </Button>
              </div>
            </div>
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

function FormField({
  label,
  error,
  children
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      {children}
      <FieldError message={error} />
    </div>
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

function FieldError({ message }: { message?: string }) {
  if (!message) {
    return null;
  }

  return <p className="text-sm text-destructive">{message}</p>;
}

function StatusBadge({ status }: { status: string }) {
  const currentStatus = statusOptions[status];

  return (
    <span
      className={cn(
        "inline-flex rounded-md px-2 py-1 text-xs font-medium ring-1 ring-inset",
        currentStatus?.className ?? "bg-slate-100 text-slate-700 ring-slate-200"
      )}
    >
      {currentStatus?.label ?? status}
    </span>
  );
}

function getSourceLabel(source: string) {
  return sourceOptions.find((item) => item.value === source)?.label ?? source;
}

function getRoomStatusLabel(status: string) {
  const labels: Record<string, string> = {
    vacant_clean: "空净",
    vacant_dirty: "空脏",
    occupied: "入住中",
    inactive: "停用"
  };

  return labels[status] ?? status;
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
