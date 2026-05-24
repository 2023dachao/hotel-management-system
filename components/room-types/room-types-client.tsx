"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  BedDouble,
  Edit,
  Loader2,
  Plus,
  Search,
  Trash2,
  X
} from "lucide-react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import {
  roomTypeSchema,
  type RoomTypeFormValues
} from "@/lib/validations/room-type";

export type RoomTypeListItem = {
  roomTypeId: string;
  roomTypeName: string;
  basePrice: number;
  maxOccupancy: number;
  bedType: string | null;
  areaSqm: number | null;
  remark: string | null;
  isActive: boolean;
  roomCount: number;
  updatedAt: string;
};

type RoomTypesClientProps = {
  initialRoomTypes: RoomTypeListItem[];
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

const defaultValues: RoomTypeFormValues = {
  roomTypeName: "",
  basePrice: 0,
  maxOccupancy: 2,
  bedType: "",
  areaSqm: undefined,
  remark: "",
  isActive: true
};

export function RoomTypesClient({ initialRoomTypes }: RoomTypesClientProps) {
  const router = useRouter();
  const [roomTypes, setRoomTypes] = useState(initialRoomTypes);
  const [keyword, setKeyword] = useState("");
  const [editingRoomType, setEditingRoomType] =
    useState<RoomTypeListItem | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [deletingRoomTypeId, setDeletingRoomTypeId] = useState<string | null>(
    null
  );
  const [isReloading, setIsReloading] = useState(false);

  const form = useForm<RoomTypeFormValues>({
    resolver: zodResolver(roomTypeSchema),
    defaultValues
  });

  const isSubmitting = form.formState.isSubmitting;

  const filteredRoomTypes = useMemo(() => {
    const normalizedKeyword = keyword.trim().toLowerCase();

    if (!normalizedKeyword) {
      return roomTypes;
    }

    return roomTypes.filter((roomType) => {
      return (
        roomType.roomTypeName.toLowerCase().includes(normalizedKeyword) ||
        (roomType.bedType ?? "").toLowerCase().includes(normalizedKeyword) ||
        (roomType.remark ?? "").toLowerCase().includes(normalizedKeyword)
      );
    });
  }, [keyword, roomTypes]);

  const summary = useMemo(() => {
    return {
      total: roomTypes.length,
      active: roomTypes.filter((roomType) => roomType.isActive).length,
      inactive: roomTypes.filter((roomType) => !roomType.isActive).length,
      used: roomTypes.filter((roomType) => roomType.roomCount > 0).length
    };
  }, [roomTypes]);

  function openCreateForm() {
    setEditingRoomType(null);
    setNotice(null);
    form.reset(defaultValues);
    setIsFormOpen(true);
  }

  function openEditForm(roomType: RoomTypeListItem) {
    setEditingRoomType(roomType);
    setNotice(null);
    form.reset({
      roomTypeName: roomType.roomTypeName,
      basePrice: roomType.basePrice,
      maxOccupancy: roomType.maxOccupancy,
      bedType: roomType.bedType ?? "",
      areaSqm: roomType.areaSqm ?? undefined,
      remark: roomType.remark ?? "",
      isActive: roomType.isActive
    });
    setIsFormOpen(true);
  }

  function closeForm() {
    setEditingRoomType(null);
    setIsFormOpen(false);
    form.reset(defaultValues);
  }

  async function reloadRoomTypes() {
    setIsReloading(true);

    try {
      const response = await fetch("/api/room-types", {
        method: "GET",
        cache: "no-store"
      });
      const result = await parseApiResponse<{ items: RoomTypeListItem[] }>(
        response
      );

      if (!response.ok || !result.success) {
        throw new Error(result.error?.message ?? "刷新房型列表失败");
      }

      setRoomTypes(result.data?.items ?? []);
      router.refresh();
    } finally {
      setIsReloading(false);
    }
  }

  async function onSubmit(values: RoomTypeFormValues) {
    setNotice(null);

    const isEditing = Boolean(editingRoomType);
    const response = await fetch("/api/room-types", {
      method: isEditing ? "PATCH" : "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(
        isEditing
          ? {
              ...values,
              roomTypeId: editingRoomType?.roomTypeId
            }
          : values
      )
    });

    const result = await parseApiResponse<RoomTypeListItem>(response);

    if (!response.ok || !result.success) {
      setNotice({
        type: "error",
        message: result.error?.message ?? "保存房型失败"
      });
      return;
    }

    await reloadRoomTypes();
    closeForm();
    setNotice({
      type: "success",
      message: isEditing ? "房型已更新" : "房型已新增"
    });
  }

  async function handleDelete(roomType: RoomTypeListItem) {
    const confirmed = window.confirm(
      `确认删除房型 ${roomType.roomTypeName}？删除后该房型不会继续出现在房型列表中。`
    );

    if (!confirmed) {
      return;
    }

    setDeletingRoomTypeId(roomType.roomTypeId);
    setNotice(null);

    try {
      const response = await fetch(
        `/api/room-types?roomTypeId=${encodeURIComponent(roomType.roomTypeId)}`,
        {
          method: "DELETE"
        }
      );
      const result = await parseApiResponse<{
        roomTypeId: string;
        deleted: boolean;
      }>(response);

      if (!response.ok || !result.success) {
        setNotice({
          type: "error",
          message: result.error?.message ?? "删除房型失败"
        });
        return;
      }

      await reloadRoomTypes();
      setNotice({
        type: "success",
        message: `房型 ${roomType.roomTypeName} 已删除`
      });
    } finally {
      setDeletingRoomTypeId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <p className="text-sm font-medium text-primary">房型管理</p>
          <h1 className="mt-2 text-2xl font-semibold tracking-normal text-slate-950">
            房型列表
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            维护酒店可售卖房型、基础价格、可住人数、床型、面积和启用状态。
          </p>
        </div>
        <Button type="button" className="gap-2" onClick={openCreateForm}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          新增房型
        </Button>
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
        <SummaryCard label="全部房型" value={summary.total} helper="当前系统房型数" />
        <SummaryCard label="启用房型" value={summary.active} helper="可用于新增房间" />
        <SummaryCard label="停用房型" value={summary.inactive} helper="不再开放选择" />
        <SummaryCard label="已使用房型" value={summary.used} helper="已有房间关联" />
      </section>

      <section className="rounded-lg border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-200 px-6 py-4 lg:flex-row lg:items-center">
          <div>
            <div className="flex items-center gap-3">
              <h2 className="text-base font-semibold tracking-normal text-slate-950">
                房型明细
              </h2>
              {isReloading ? (
                <Loader2
                  className="h-4 w-4 animate-spin text-slate-400"
                  aria-hidden="true"
                />
              ) : null}
            </div>
            <p className="mt-1 text-sm text-slate-500">
              共 {roomTypes.length} 个房型，当前显示 {filteredRoomTypes.length} 个。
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
              placeholder="搜索房型名称、床型或备注"
              className="pl-9"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[1040px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-6 py-3 font-medium">房型名称</th>
                <th className="px-6 py-3 font-medium">基础价格</th>
                <th className="px-6 py-3 font-medium">可住人数</th>
                <th className="px-6 py-3 font-medium">床型</th>
                <th className="px-6 py-3 font-medium">面积</th>
                <th className="px-6 py-3 font-medium">状态</th>
                <th className="px-6 py-3 font-medium">房间数</th>
                <th className="px-6 py-3 font-medium">备注</th>
                <th className="px-6 py-3 text-right font-medium">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredRoomTypes.map((roomType) => (
                <tr key={roomType.roomTypeId} className="bg-white">
                  <td className="px-6 py-4 font-semibold text-slate-950">
                    {roomType.roomTypeName}
                  </td>
                  <td className="px-6 py-4 text-slate-600">
                    {priceFormatter.format(roomType.basePrice)}
                  </td>
                  <td className="px-6 py-4 text-slate-600">
                    {roomType.maxOccupancy} 人
                  </td>
                  <td className="px-6 py-4 text-slate-600">
                    {roomType.bedType || "-"}
                  </td>
                  <td className="px-6 py-4 text-slate-600">
                    {roomType.areaSqm ? `${roomType.areaSqm}㎡` : "-"}
                  </td>
                  <td className="px-6 py-4">
                    <StatusBadge isActive={roomType.isActive} />
                  </td>
                  <td className="px-6 py-4 text-slate-600">
                    {roomType.roomCount} 间
                  </td>
                  <td className="max-w-[260px] truncate px-6 py-4 text-slate-600">
                    {roomType.remark || "-"}
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="gap-2"
                        onClick={() => openEditForm(roomType)}
                      >
                        <Edit className="h-4 w-4" aria-hidden="true" />
                        编辑
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="gap-2 text-destructive hover:text-destructive"
                        onClick={() => handleDelete(roomType)}
                        disabled={deletingRoomTypeId === roomType.roomTypeId}
                      >
                        {deletingRoomTypeId === roomType.roomTypeId ? (
                          <Loader2
                            className="h-4 w-4 animate-spin"
                            aria-hidden="true"
                          />
                        ) : (
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        )}
                        删除
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
              {filteredRoomTypes.length === 0 ? (
                <tr>
                  <td className="px-6 py-12 text-center text-slate-500" colSpan={9}>
                    <BedDouble
                      className="mx-auto h-10 w-10 text-slate-300"
                      aria-hidden="true"
                    />
                    <p className="mt-3 text-sm">暂无房型数据</p>
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>

      {isFormOpen ? (
        <section className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 px-4 py-6">
          <div className="max-h-[calc(100vh-48px)] w-full max-w-2xl overflow-y-auto rounded-lg bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-lg font-semibold tracking-normal text-slate-950">
                  {editingRoomType ? "编辑房型" : "新增房型"}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  房型名称必须唯一，启用后可在房间管理中选择。
                </p>
              </div>
              <Button type="button" variant="ghost" size="icon" onClick={closeForm}>
                <X className="h-5 w-5" aria-hidden="true" />
              </Button>
            </div>

            <form className="space-y-5 px-6 py-5" onSubmit={form.handleSubmit(onSubmit)}>
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="roomTypeName">房型名称</Label>
                  <Input
                    id="roomTypeName"
                    placeholder="例如 豪华大床房"
                    {...form.register("roomTypeName")}
                  />
                  <FieldError message={form.formState.errors.roomTypeName?.message} />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="basePrice">基础价格</Label>
                  <Input
                    id="basePrice"
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="例如 399"
                    {...form.register("basePrice")}
                  />
                  <FieldError message={form.formState.errors.basePrice?.message} />
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-3">
                <div className="space-y-2">
                  <Label htmlFor="maxOccupancy">可住人数</Label>
                  <Input
                    id="maxOccupancy"
                    type="number"
                    min="1"
                    max="10"
                    step="1"
                    {...form.register("maxOccupancy")}
                  />
                  <FieldError message={form.formState.errors.maxOccupancy?.message} />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="bedType">床型</Label>
                  <Input
                    id="bedType"
                    placeholder="例如 1 张 1.8 米大床"
                    {...form.register("bedType")}
                  />
                  <FieldError message={form.formState.errors.bedType?.message} />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="areaSqm">面积</Label>
                  <Input
                    id="areaSqm"
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="例如 35"
                    {...form.register("areaSqm")}
                  />
                  <FieldError message={form.formState.errors.areaSqm?.message} />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="remark">备注</Label>
                <textarea
                  id="remark"
                  rows={4}
                  placeholder="可填写房型说明、内部售卖提示或维护备注"
                  className="flex w-full resize-none rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  {...form.register("remark")}
                />
                <FieldError message={form.formState.errors.remark?.message} />
              </div>

              <label className="flex items-center gap-3 rounded-md border border-slate-200 bg-slate-50 px-4 py-3 text-sm">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-slate-300 text-primary focus:ring-primary"
                  {...form.register("isActive")}
                />
                <span>
                  <span className="font-medium text-slate-900">启用房型</span>
                  <span className="ml-2 text-slate-500">
                    启用后可在新增或编辑房间时选择
                  </span>
                </span>
              </label>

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
    </div>
  );
}

function SummaryCard({
  label,
  value,
  helper
}: {
  label: string;
  value: number;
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

function StatusBadge({ isActive }: { isActive: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex rounded-md px-2 py-1 text-xs font-medium ring-1 ring-inset",
        isActive
          ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
          : "bg-slate-100 text-slate-700 ring-slate-200"
      )}
    >
      {isActive ? "启用" : "停用"}
    </span>
  );
}

function FieldError({ message }: { message?: string }) {
  if (!message) {
    return null;
  }

  return <p className="text-sm text-destructive">{message}</p>;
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
