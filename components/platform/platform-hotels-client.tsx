"use client";

import { useMemo, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  Building2,
  Loader2,
  Pencil,
  Plus,
  Power,
  Search,
  X
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

type HotelStatusValue = "ACTIVE" | "INACTIVE";

export type PlatformHotelItem = {
  id: string;
  name: string;
  contactName: string | null;
  phone: string | null;
  address: string | null;
  status: HotelStatusValue;
  planName: string;
  expiresAt: string | null;
  remark: string | null;
  employeeCount: number;
  roomCount: number;
  createdAt: string;
  updatedAt: string;
};

type HotelFormState = {
  name: string;
  contactName: string;
  phone: string;
  address: string;
  status: HotelStatusValue;
  planName: string;
  expiresAt: string;
  remark: string;
  createAdmin: boolean;
  adminEmployeeName: string;
  adminLoginName: string;
  adminPassword: string;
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

const defaultForm: HotelFormState = {
  name: "",
  contactName: "",
  phone: "",
  address: "",
  status: "ACTIVE",
  planName: "基础版",
  expiresAt: "",
  remark: "",
  createAdmin: true,
  adminEmployeeName: "",
  adminLoginName: "",
  adminPassword: ""
};

const statusLabels: Record<HotelStatusValue, string> = {
  ACTIVE: "启用",
  INACTIVE: "禁用"
};

const dateFormatter = new Intl.DateTimeFormat("zh-CN", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit"
});

export function PlatformHotelsClient({
  initialHotels
}: {
  initialHotels: PlatformHotelItem[];
}) {
  const router = useRouter();
  const [hotels, setHotels] = useState(initialHotels);
  const [keyword, setKeyword] = useState("");
  const [notice, setNotice] = useState<Notice>(null);
  const [form, setForm] = useState<HotelFormState>(defaultForm);
  const [editingHotel, setEditingHotel] = useState<PlatformHotelItem | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusChangingId, setStatusChangingId] = useState<string | null>(null);

  const filteredHotels = useMemo(() => {
    const normalizedKeyword = keyword.trim().toLowerCase();

    if (!normalizedKeyword) {
      return hotels;
    }

    return hotels.filter((hotel) =>
      [
        hotel.name,
        hotel.contactName,
        hotel.phone,
        hotel.address,
        hotel.planName
      ]
        .filter(Boolean)
        .some((value) => value!.toLowerCase().includes(normalizedKeyword))
    );
  }, [hotels, keyword]);

  function openCreateForm() {
    setEditingHotel(null);
    setForm(defaultForm);
    setNotice(null);
    setIsFormOpen(true);
  }

  function openEditForm(hotel: PlatformHotelItem) {
    setEditingHotel(hotel);
    setForm({
      name: hotel.name,
      contactName: hotel.contactName ?? "",
      phone: hotel.phone ?? "",
      address: hotel.address ?? "",
      status: hotel.status,
      planName: hotel.planName,
      expiresAt: hotel.expiresAt ? hotel.expiresAt.slice(0, 10) : "",
      remark: hotel.remark ?? "",
      createAdmin: false,
      adminEmployeeName: "",
      adminLoginName: "",
      adminPassword: ""
    });
    setNotice(null);
    setIsFormOpen(true);
  }

  function closeForm() {
    setIsFormOpen(false);
    setEditingHotel(null);
    setForm(defaultForm);
  }

  function updateForm<K extends keyof HotelFormState>(
    key: K,
    value: HotelFormState[K]
  ) {
    setForm((current) => ({
      ...current,
      [key]: value
    }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSubmitting(true);
    setNotice(null);

    try {
      const payload = editingHotel
        ? {
            name: form.name,
            contactName: form.contactName,
            phone: form.phone,
            address: form.address,
            status: form.status,
            planName: form.planName,
            expiresAt: form.expiresAt,
            remark: form.remark
          }
        : form;

      const response = await fetch(
        editingHotel ? `/api/platform/hotels/${editingHotel.id}` : "/api/platform/hotels",
        {
          method: editingHotel ? "PATCH" : "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify(payload)
        }
      );

      const result = (await response.json()) as ApiResult<PlatformHotelItem>;

      if (!response.ok || !result.success || !result.data) {
        const fieldMessage = result.error?.fields?.[0]?.message;
        throw new Error(fieldMessage || result.error?.message || "酒店保存失败");
      }

      if (editingHotel) {
        setHotels((current) =>
          current.map((hotel) =>
            hotel.id === result.data!.id ? result.data! : hotel
          )
        );
        setNotice({
          type: "success",
          message: "酒店信息已更新"
        });
      } else {
        setHotels((current) => [result.data!, ...current]);
        setNotice({
          type: "success",
          message: "酒店已创建"
        });
      }

      closeForm();
      router.refresh();
    } catch (error) {
      setNotice({
        type: "error",
        message: error instanceof Error ? error.message : "酒店保存失败"
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleToggleStatus(hotel: PlatformHotelItem) {
    const nextStatus: HotelStatusValue =
      hotel.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";

    if (
      nextStatus === "INACTIVE" &&
      !window.confirm("禁用酒店后，该酒店下所有员工将不能登录。确定继续？")
    ) {
      return;
    }

    setStatusChangingId(hotel.id);
    setNotice(null);

    try {
      const response = await fetch(`/api/platform/hotels/${hotel.id}/status`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          status: nextStatus
        })
      });

      const result = (await response.json()) as ApiResult<PlatformHotelItem>;

      if (!response.ok || !result.success || !result.data) {
        throw new Error(result.error?.message || "酒店状态更新失败");
      }

      setHotels((current) =>
        current.map((item) => (item.id === result.data!.id ? result.data! : item))
      );
      setNotice({
        type: "success",
        message: `酒店已${nextStatus === "ACTIVE" ? "启用" : "禁用"}`
      });
      router.refresh();
    } catch (error) {
      setNotice({
        type: "error",
        message: error instanceof Error ? error.message : "酒店状态更新失败"
      });
    } finally {
      setStatusChangingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <p className="text-sm font-medium text-slate-500">平台后台</p>
          <h1 className="mt-2 text-2xl font-semibold tracking-normal text-slate-950">
            酒店管理
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            管理所有入驻酒店，维护酒店状态、套餐和默认管理员账号。
          </p>
        </div>
        <Button onClick={openCreateForm}>
          <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
          新增酒店
        </Button>
      </div>

      {notice ? (
        <div
          className={cn(
            "rounded-md border px-4 py-3 text-sm",
            notice.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
              : "border-rose-200 bg-rose-50 text-rose-700"
          )}
        >
          {notice.message}
        </div>
      ) : null}

      <div className="rounded-lg border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-4 border-b border-slate-200 px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-base font-semibold tracking-normal text-slate-950">
              酒店列表
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              共 {hotels.length} 家酒店，当前显示 {filteredHotels.length} 家。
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
              className="pl-9"
              placeholder="搜索酒店、联系人、电话"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-5 py-3 font-medium">酒店</th>
                <th className="px-5 py-3 font-medium">联系人</th>
                <th className="px-5 py-3 font-medium">状态</th>
                <th className="px-5 py-3 font-medium">套餐</th>
                <th className="px-5 py-3 font-medium">到期时间</th>
                <th className="px-5 py-3 font-medium">员工 / 房间</th>
                <th className="px-5 py-3 font-medium">创建时间</th>
                <th className="px-5 py-3 text-right font-medium">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredHotels.map((hotel) => (
                <tr key={hotel.id} className="bg-white">
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-slate-100 text-slate-700">
                        <Building2 className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-medium text-slate-950">
                          {hotel.name}
                        </div>
                        <div className="mt-1 max-w-[260px] truncate text-xs text-slate-500">
                          {hotel.address || "未填写地址"}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="px-5 py-4 text-slate-600">
                    <div>{hotel.contactName || "-"}</div>
                    <div className="mt-1 text-xs text-slate-500">
                      {hotel.phone || "-"}
                    </div>
                  </td>
                  <td className="px-5 py-4">
                    <StatusBadge status={hotel.status} />
                  </td>
                  <td className="px-5 py-4 text-slate-600">{hotel.planName}</td>
                  <td className="px-5 py-4 text-slate-600">
                    {formatDate(hotel.expiresAt)}
                  </td>
                  <td className="px-5 py-4 text-slate-600">
                    {hotel.employeeCount} 人 / {hotel.roomCount} 间
                  </td>
                  <td className="px-5 py-4 text-slate-600">
                    {formatDate(hotel.createdAt)}
                  </td>
                  <td className="px-5 py-4">
                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => openEditForm(hotel)}
                      >
                        <Pencil className="mr-2 h-4 w-4" aria-hidden="true" />
                        编辑
                      </Button>
                      <Button
                        type="button"
                        variant={hotel.status === "ACTIVE" ? "outline" : "default"}
                        size="sm"
                        disabled={statusChangingId === hotel.id}
                        onClick={() => handleToggleStatus(hotel)}
                      >
                        {statusChangingId === hotel.id ? (
                          <Loader2
                            className="mr-2 h-4 w-4 animate-spin"
                            aria-hidden="true"
                          />
                        ) : (
                          <Power className="mr-2 h-4 w-4" aria-hidden="true" />
                        )}
                        {hotel.status === "ACTIVE" ? "禁用" : "启用"}
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
              {filteredHotels.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-5 py-12 text-center text-slate-500">
                    暂无酒店数据
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </div>

      {isFormOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4">
          <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-lg bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-lg font-semibold tracking-normal text-slate-950">
                  {editingHotel ? "编辑酒店" : "新增酒店"}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {editingHotel
                    ? "修改酒店基础信息和运营状态。"
                    : "创建酒店主体，可同时创建该酒店默认管理员账号。"}
                </p>
              </div>
              <Button type="button" variant="ghost" size="icon" onClick={closeForm}>
                <X className="h-4 w-4" aria-hidden="true" />
                <span className="sr-only">关闭</span>
              </Button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-6 px-6 py-5">
              <div className="grid gap-4 md:grid-cols-2">
                <Field label="酒店名称" required>
                  <Input
                    value={form.name}
                    onChange={(event) => updateForm("name", event.target.value)}
                    required
                    maxLength={120}
                  />
                </Field>
                <Field label="联系人">
                  <Input
                    value={form.contactName}
                    onChange={(event) =>
                      updateForm("contactName", event.target.value)
                    }
                    maxLength={50}
                  />
                </Field>
                <Field label="联系电话">
                  <Input
                    value={form.phone}
                    onChange={(event) => updateForm("phone", event.target.value)}
                    maxLength={30}
                  />
                </Field>
                <Field label="状态">
                  <select
                    value={form.status}
                    onChange={(event) =>
                      updateForm("status", event.target.value as HotelStatusValue)
                    }
                    className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <option value="ACTIVE">启用</option>
                    <option value="INACTIVE">禁用</option>
                  </select>
                </Field>
                <Field label="套餐版本" required>
                  <Input
                    value={form.planName}
                    onChange={(event) => updateForm("planName", event.target.value)}
                    required
                    maxLength={50}
                  />
                </Field>
                <Field label="到期时间">
                  <Input
                    type="date"
                    value={form.expiresAt}
                    onChange={(event) =>
                      updateForm("expiresAt", event.target.value)
                    }
                  />
                </Field>
                <Field label="地址">
                  <Input
                    value={form.address}
                    onChange={(event) => updateForm("address", event.target.value)}
                    maxLength={500}
                  />
                </Field>
                <Field label="备注">
                  <Input
                    value={form.remark}
                    onChange={(event) => updateForm("remark", event.target.value)}
                    maxLength={500}
                  />
                </Field>
              </div>

              {!editingHotel ? (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                  <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={form.createAdmin}
                      onChange={(event) =>
                        updateForm("createAdmin", event.target.checked)
                      }
                      className="h-4 w-4 rounded border-slate-300"
                    />
                    同时创建默认管理员账号
                  </label>

                  {form.createAdmin ? (
                    <div className="mt-4 grid gap-4 md:grid-cols-3">
                      <Field label="管理员姓名" required>
                        <Input
                          value={form.adminEmployeeName}
                          onChange={(event) =>
                            updateForm("adminEmployeeName", event.target.value)
                          }
                          required
                          maxLength={50}
                        />
                      </Field>
                      <Field label="登录账号" required>
                        <Input
                          value={form.adminLoginName}
                          onChange={(event) =>
                            updateForm("adminLoginName", event.target.value)
                          }
                          required
                          maxLength={50}
                        />
                      </Field>
                      <Field label="登录密码" required>
                        <Input
                          type="password"
                          value={form.adminPassword}
                          onChange={(event) =>
                            updateForm("adminPassword", event.target.value)
                          }
                          required
                          minLength={8}
                          maxLength={72}
                        />
                      </Field>
                    </div>
                  ) : null}
                </div>
              ) : null}

              <div className="flex justify-end gap-3 border-t border-slate-200 pt-5">
                <Button
                  type="button"
                  variant="outline"
                  onClick={closeForm}
                  disabled={isSubmitting}
                >
                  取消
                </Button>
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting ? (
                    <Loader2
                      className="mr-2 h-4 w-4 animate-spin"
                      aria-hidden="true"
                    />
                  ) : null}
                  {editingHotel ? "保存修改" : "创建酒店"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function Field({
  label,
  required,
  children
}: {
  label: string;
  required?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="space-y-2">
      <Label>
        {label}
        {required ? <span className="ml-1 text-rose-500">*</span> : null}
      </Label>
      {children}
    </div>
  );
}

function StatusBadge({ status }: { status: HotelStatusValue }) {
  return (
    <span
      className={cn(
        "inline-flex rounded-md px-2 py-1 text-xs font-medium ring-1 ring-inset",
        status === "ACTIVE"
          ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
          : "bg-slate-100 text-slate-600 ring-slate-200"
      )}
    >
      {statusLabels[status]}
    </span>
  );
}

function formatDate(value: string | null) {
  if (!value) {
    return "-";
  }

  return dateFormatter.format(new Date(value));
}
