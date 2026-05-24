"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  DoorOpen,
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
  roomSchema,
  type RoomFormValues,
  type RoomStatusValue
} from "@/lib/validations/room";

type RoomListItem = {
  roomId: string;
  roomNo: string;
  roomTypeId: string;
  roomTypeName: string;
  floor: string | null;
  status: RoomStatusValue;
  remark: string | null;
  updatedAt: string;
};

type RoomTypeOption = {
  roomTypeId: string;
  roomTypeName: string;
};

type RoomsClientProps = {
  initialRooms: RoomListItem[];
  roomTypes: RoomTypeOption[];
  permissions: string[];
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

const statusOptions: Array<{
  value: RoomStatusValue;
  label: string;
  className: string;
}> = [
  {
    value: "VACANT_CLEAN",
    label: "空净",
    className: "bg-emerald-50 text-emerald-700 ring-emerald-200"
  },
  {
    value: "VACANT_DIRTY",
    label: "空脏",
    className: "bg-amber-50 text-amber-700 ring-amber-200"
  },
  {
    value: "OCCUPIED",
    label: "入住中",
    className: "bg-blue-50 text-blue-700 ring-blue-200"
  },
  {
    value: "INACTIVE",
    label: "停用",
    className: "bg-slate-100 text-slate-700 ring-slate-200"
  }
];

const defaultValues: RoomFormValues = {
  roomNo: "",
  roomTypeId: "",
  floor: "",
  status: "VACANT_CLEAN",
  remark: ""
};

export function RoomsClient({
  initialRooms,
  roomTypes,
  permissions
}: RoomsClientProps) {
  const router = useRouter();
  const [rooms, setRooms] = useState(initialRooms);
  const [keyword, setKeyword] = useState("");
  const [editingRoom, setEditingRoom] = useState<RoomListItem | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [deletingRoomId, setDeletingRoomId] = useState<string | null>(null);
  const [isReloading, setIsReloading] = useState(false);

  const form = useForm<RoomFormValues>({
    resolver: zodResolver(roomSchema),
    defaultValues
  });

  const isSubmitting = form.formState.isSubmitting;

  const filteredRooms = useMemo(() => {
    const normalizedKeyword = keyword.trim().toLowerCase();

    if (!normalizedKeyword) {
      return rooms;
    }

    return rooms.filter((room) => {
      return (
        room.roomNo.toLowerCase().includes(normalizedKeyword) ||
        room.roomTypeName.toLowerCase().includes(normalizedKeyword) ||
        (room.floor ?? "").toLowerCase().includes(normalizedKeyword)
      );
    });
  }, [keyword, rooms]);

  const statusSummary = useMemo(() => {
    return statusOptions.map((status) => ({
      ...status,
      count: rooms.filter((room) => room.status === status.value).length
    }));
  }, [rooms]);

  function openCreateForm() {
    setEditingRoom(null);
    setNotice(null);
    form.reset({
      ...defaultValues,
      roomTypeId: roomTypes[0]?.roomTypeId ?? ""
    });
    setIsFormOpen(true);
  }

  function openEditForm(room: RoomListItem) {
    setEditingRoom(room);
    setNotice(null);
    form.reset({
      roomNo: room.roomNo,
      roomTypeId: room.roomTypeId,
      floor: room.floor ?? "",
      status: room.status,
      remark: room.remark ?? ""
    });
    setIsFormOpen(true);
  }

  function closeForm() {
    setEditingRoom(null);
    setIsFormOpen(false);
    form.reset(defaultValues);
  }

  async function reloadRooms() {
    setIsReloading(true);

    try {
      const response = await fetch("/api/rooms", {
        method: "GET",
        cache: "no-store"
      });
      const result = await parseApiResponse<{ items: RoomListItem[] }>(response);

      if (!response.ok || !result.success) {
        throw new Error(result.error?.message ?? "刷新房间列表失败");
      }

      setRooms(result.data?.items ?? []);
      router.refresh();
    } finally {
      setIsReloading(false);
    }
  }

  async function onSubmit(values: RoomFormValues) {
    setNotice(null);

    const isEditing = Boolean(editingRoom);
    const endpoint = isEditing && editingRoom
      ? `/api/rooms/${encodeURIComponent(editingRoom.roomId)}`
      : "/api/rooms";

    const response = await fetch(endpoint, {
      method: isEditing ? "PUT" : "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(values)
    });

    const result = await parseApiResponse<RoomListItem>(response);

    if (!response.ok || !result.success) {
      setNotice({
        type: "error",
        message: result.error?.message ?? "保存房间失败"
      });
      return;
    }

    if (!result.data) {
      setNotice({
        type: "error",
        message: "保存成功但服务端没有返回房间数据"
      });
      return;
    }

    await reloadRooms();
    closeForm();
    setNotice({
      type: "success",
      message: isEditing ? "房间已更新" : "房间已新增"
    });
  }

  async function handleDelete(room: RoomListItem) {
    const confirmed = window.confirm(
      `确认删除房间 ${room.roomNo}？删除后该房间不会继续出现在房间列表中。`
    );

    if (!confirmed) {
      return;
    }

    setDeletingRoomId(room.roomId);
    setNotice(null);

    try {
      const response = await fetch(`/api/rooms/${encodeURIComponent(room.roomId)}`, {
        method: "DELETE"
      });
      const result = await parseApiResponse<{ roomId: string; deleted: boolean }>(
        response
      );

      if (!response.ok || !result.success) {
        setNotice({
          type: "error",
          message: result.error?.message ?? "删除房间失败"
        });
        return;
      }

      await reloadRooms();
      setNotice({
        type: "success",
        message: `房间 ${room.roomNo} 已删除`
      });
    } finally {
      setDeletingRoomId(null);
    }
  }

  const hasRoomTypes = roomTypes.length > 0;
  const canCreate = permissions.includes("rooms.create");
  const canUpdate = permissions.includes("rooms.update");
  const canDelete = permissions.includes("rooms.delete");
  const canClean = permissions.includes("rooms.clean");

  async function markRoomClean(room: RoomListItem) {
    setNotice(null);

    const response = await fetch(`/api/rooms/${encodeURIComponent(room.roomId)}/clean`, {
      method: "POST"
    });
    const result = await parseApiResponse<RoomListItem>(response);

    if (!response.ok || !result.success) {
      setNotice({
        type: "error",
        message: result.error?.message ?? "更新房态失败"
      });
      return;
    }

    await reloadRooms();
    setNotice({
      type: "success",
      message: `房间 ${room.roomNo} 已标记为空净`
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <p className="text-sm font-medium text-primary">房间管理</p>
          <h1 className="mt-2 text-2xl font-semibold tracking-normal text-slate-950">
            房间列表
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            管理酒店物理房间、所属房型、楼层、当前房态和内部备注。
          </p>
        </div>
        <Button
          type="button"
          className="gap-2"
          onClick={openCreateForm}
          disabled={!hasRoomTypes || !canCreate}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          新增房间
        </Button>
      </div>

      {!hasRoomTypes ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          当前没有可用房型。请先执行 seed 或在房型管理中创建启用房型。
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
        {statusSummary.map((status) => (
          <div
            key={status.value}
            className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm"
          >
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-slate-500">{status.label}</p>
              <StatusBadge status={status.value} />
            </div>
            <p className="mt-4 text-2xl font-semibold tracking-normal text-slate-950">
              {status.count}
            </p>
            <p className="mt-2 text-xs text-slate-500">当前房间数</p>
          </div>
        ))}
      </section>

      <section className="rounded-lg border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-200 px-6 py-4 lg:flex-row lg:items-center">
          <div>
            <div className="flex items-center gap-3">
              <h2 className="text-base font-semibold tracking-normal text-slate-950">
                房间明细
              </h2>
              {isReloading ? (
                <Loader2 className="h-4 w-4 animate-spin text-slate-400" aria-hidden="true" />
              ) : null}
            </div>
            <p className="mt-1 text-sm text-slate-500">
              共 {rooms.length} 间房，当前显示 {filteredRooms.length} 间。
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
              placeholder="搜索房号、房型或楼层"
              className="pl-9"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-6 py-3 font-medium">房间号</th>
                <th className="px-6 py-3 font-medium">房型</th>
                <th className="px-6 py-3 font-medium">楼层</th>
                <th className="px-6 py-3 font-medium">状态</th>
                <th className="px-6 py-3 font-medium">备注</th>
                <th className="px-6 py-3 text-right font-medium">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredRooms.map((room) => (
                <tr key={room.roomId} className="bg-white">
                  <td className="px-6 py-4 font-semibold text-slate-950">
                    {room.roomNo}
                  </td>
                  <td className="px-6 py-4 text-slate-600">{room.roomTypeName}</td>
                  <td className="px-6 py-4 text-slate-600">{room.floor || "-"}</td>
                  <td className="px-6 py-4">
                    <StatusBadge status={room.status} />
                  </td>
                  <td className="max-w-[280px] truncate px-6 py-4 text-slate-600">
                    {room.remark || "-"}
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex justify-end gap-2">
                      {canUpdate ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="gap-2"
                          onClick={() => openEditForm(room)}
                        >
                          <Edit className="h-4 w-4" aria-hidden="true" />
                          编辑
                        </Button>
                      ) : null}
                      {canClean && room.status === "VACANT_DIRTY" ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => markRoomClean(room)}
                        >
                          标为空净
                        </Button>
                      ) : null}
                      {canDelete ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="gap-2 text-destructive hover:text-destructive"
                          onClick={() => handleDelete(room)}
                          disabled={deletingRoomId === room.roomId}
                        >
                          {deletingRoomId === room.roomId ? (
                            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                          ) : (
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          )}
                          删除
                        </Button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
              {filteredRooms.length === 0 ? (
                <tr>
                  <td className="px-6 py-12 text-center text-slate-500" colSpan={6}>
                    <DoorOpen className="mx-auto h-10 w-10 text-slate-300" aria-hidden="true" />
                    <p className="mt-3 text-sm">暂无房间数据</p>
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>

      {isFormOpen ? (
        <section className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 px-4 py-6">
          <div className="w-full max-w-2xl rounded-lg bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-lg font-semibold tracking-normal text-slate-950">
                  {editingRoom ? "编辑房间" : "新增房间"}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  房间号在酒店内必须唯一。
                </p>
              </div>
              <Button type="button" variant="ghost" size="icon" onClick={closeForm}>
                <X className="h-5 w-5" aria-hidden="true" />
              </Button>
            </div>

            <form className="space-y-5 px-6 py-5" onSubmit={form.handleSubmit(onSubmit)}>
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="roomNo">房间号</Label>
                  <Input id="roomNo" placeholder="例如 301" {...form.register("roomNo")} />
                  <FieldError message={form.formState.errors.roomNo?.message} />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="roomTypeId">房型</Label>
                  <select
                    id="roomTypeId"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
                    {...form.register("roomTypeId")}
                  >
                    <option value="">请选择房型</option>
                    {roomTypes.map((roomType) => (
                      <option key={roomType.roomTypeId} value={roomType.roomTypeId}>
                        {roomType.roomTypeName}
                      </option>
                    ))}
                  </select>
                  <FieldError message={form.formState.errors.roomTypeId?.message} />
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="floor">楼层</Label>
                  <Input id="floor" placeholder="例如 3F" {...form.register("floor")} />
                  <FieldError message={form.formState.errors.floor?.message} />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="status">状态</Label>
                  <select
                    id="status"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    {...form.register("status")}
                  >
                    {statusOptions.map((status) => (
                      <option key={status.value} value={status.value}>
                        {status.label}
                      </option>
                    ))}
                  </select>
                  <FieldError message={form.formState.errors.status?.message} />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="remark">备注</Label>
                <textarea
                  id="remark"
                  rows={4}
                  placeholder="可填写房间朝向、维修提醒或内部说明"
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

function StatusBadge({ status }: { status: RoomStatusValue }) {
  const currentStatus = statusOptions.find((item) => item.value === status);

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
