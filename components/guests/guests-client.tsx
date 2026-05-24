"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Edit,
  Eye,
  Loader2,
  Plus,
  Search,
  Trash2,
  UserRound,
  X
} from "lucide-react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import {
  guestSchema,
  type GuestFormValues,
  type GuestGenderValue,
  type GuestMemberLevelValue,
  type GuestSourceValue
} from "@/lib/validations/guest";

export type GuestListItem = {
  guestId: string;
  guestName: string;
  phone: string | null;
  idCardNo: string | null;
  gender: string;
  memberLevel: string;
  source: string;
  remark: string | null;
  checkInCount: number;
  reservationCount: number;
  totalConsumption: number;
  lastCheckInAt: string | null;
  createdAt: string;
  updatedAt: string;
};

type GuestsClientProps = {
  initialGuests: GuestListItem[];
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

const genderOptions: Array<{
  value: GuestGenderValue;
  label: string;
}> = [
  { value: "MALE", label: "男" },
  { value: "FEMALE", label: "女" },
  { value: "OTHER", label: "其他" }
];

const memberLevelOptions: Array<{
  value: GuestMemberLevelValue;
  label: string;
}> = [
  { value: "REGULAR", label: "普通会员" },
  { value: "SILVER", label: "银卡会员" },
  { value: "GOLD", label: "金卡会员" },
  { value: "PLATINUM", label: "铂金会员" }
];

const sourceOptions: Array<{
  value: GuestSourceValue;
  label: string;
}> = [
  { value: "WALK_IN", label: "散客" },
  { value: "PHONE", label: "电话" },
  { value: "WECHAT", label: "微信" },
  { value: "MEITUAN", label: "美团" },
  { value: "CTRIP", label: "携程" },
  { value: "DOUYIN", label: "抖音" },
  { value: "OTHER", label: "其他" }
];

const defaultValues: GuestFormValues = {
  guestName: "",
  phone: "",
  idCardNo: "",
  gender: "OTHER",
  memberLevel: "REGULAR",
  source: "WALK_IN",
  remark: ""
};

export function GuestsClient({ initialGuests }: GuestsClientProps) {
  const router = useRouter();
  const [guests, setGuests] = useState(initialGuests);
  const [keyword, setKeyword] = useState("");
  const [editingGuest, setEditingGuest] = useState<GuestListItem | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [deletingGuestId, setDeletingGuestId] = useState<string | null>(null);
  const [isReloading, setIsReloading] = useState(false);

  const form = useForm<GuestFormValues>({
    resolver: zodResolver(guestSchema),
    defaultValues
  });

  const isSubmitting = form.formState.isSubmitting;

  const filteredGuests = useMemo(() => {
    const normalizedKeyword = keyword.trim().toLowerCase();

    if (!normalizedKeyword) {
      return guests;
    }

    return guests.filter((guest) => {
      return (
        guest.guestName.toLowerCase().includes(normalizedKeyword) ||
        (guest.phone ?? "").toLowerCase().includes(normalizedKeyword) ||
        (guest.idCardNo ?? "").toLowerCase().includes(normalizedKeyword)
      );
    });
  }, [guests, keyword]);

  const summary = useMemo(() => {
    return {
      total: guests.length,
      withCheckIns: guests.filter((guest) => guest.checkInCount > 0).length,
      members: guests.filter((guest) => guest.memberLevel !== "REGULAR").length,
      totalConsumption: guests.reduce(
        (sum, guest) => sum + guest.totalConsumption,
        0
      )
    };
  }, [guests]);

  function openCreateForm() {
    setEditingGuest(null);
    setNotice(null);
    form.reset(defaultValues);
    setIsFormOpen(true);
  }

  function openEditForm(guest: GuestListItem) {
    setEditingGuest(guest);
    setNotice(null);
    form.reset({
      guestName: guest.guestName,
      phone: guest.phone ?? "",
      idCardNo: guest.idCardNo ?? "",
      gender: normalizeOption(
        guest.gender,
        genderOptions,
        "OTHER"
      ) as GuestGenderValue,
      memberLevel: normalizeOption(
        guest.memberLevel,
        memberLevelOptions,
        "REGULAR"
      ) as GuestMemberLevelValue,
      source: normalizeOption(
        guest.source,
        sourceOptions,
        "WALK_IN"
      ) as GuestSourceValue,
      remark: guest.remark ?? ""
    });
    setIsFormOpen(true);
  }

  function closeForm() {
    setEditingGuest(null);
    setIsFormOpen(false);
    form.reset(defaultValues);
  }

  async function reloadGuests() {
    setIsReloading(true);

    try {
      const response = await fetch("/api/guests", {
        method: "GET",
        cache: "no-store"
      });
      const result = await parseApiResponse<{ items: GuestListItem[] }>(response);

      if (!response.ok || !result.success) {
        throw new Error(result.error?.message ?? "刷新客户列表失败");
      }

      setGuests(result.data?.items ?? []);
      router.refresh();
    } finally {
      setIsReloading(false);
    }
  }

  async function onSubmit(values: GuestFormValues) {
    setNotice(null);

    const isEditing = Boolean(editingGuest);
    const endpoint =
      isEditing && editingGuest
        ? `/api/guests/${encodeURIComponent(editingGuest.guestId)}`
        : "/api/guests";

    const response = await fetch(endpoint, {
      method: isEditing ? "PATCH" : "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(values)
    });

    const result = await parseApiResponse<GuestListItem>(response);

    if (!response.ok || !result.success) {
      setNotice({
        type: "error",
        message: result.error?.message ?? "保存客户失败"
      });
      return;
    }

    await reloadGuests();
    closeForm();
    setNotice({
      type: "success",
      message: isEditing ? "客户已更新" : "客户已新增"
    });
  }

  async function handleDelete(guest: GuestListItem) {
    const confirmed = window.confirm(
      `确认删除客户 ${guest.guestName}？有关联入住或预订记录的客户不能删除。`
    );

    if (!confirmed) {
      return;
    }

    setDeletingGuestId(guest.guestId);
    setNotice(null);

    try {
      const response = await fetch(`/api/guests/${encodeURIComponent(guest.guestId)}`, {
        method: "DELETE"
      });
      const result = await parseApiResponse<{ guestId: string; deleted: boolean }>(
        response
      );

      if (!response.ok || !result.success) {
        setNotice({
          type: "error",
          message: result.error?.message ?? "删除客户失败"
        });
        return;
      }

      await reloadGuests();
      setNotice({
        type: "success",
        message: `客户 ${guest.guestName} 已删除`
      });
    } finally {
      setDeletingGuestId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <p className="text-sm font-medium text-primary">客户管理</p>
          <h1 className="mt-2 text-2xl font-semibold tracking-normal text-slate-950">
            客户档案
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            管理住客基础资料、会员等级、来源渠道，并查看入住和预订历史。
          </p>
        </div>
        <Button type="button" className="gap-2" onClick={openCreateForm}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          新增客户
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
        <SummaryCard label="客户总数" value={summary.total.toString()} />
        <SummaryCard label="有入住记录" value={summary.withCheckIns.toString()} />
        <SummaryCard label="会员客户" value={summary.members.toString()} />
        <SummaryCard
          label="累计消费"
          value={formatCurrency(summary.totalConsumption)}
        />
      </section>

      <section className="rounded-lg border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-200 px-6 py-4 lg:flex-row lg:items-center">
          <div>
            <div className="flex items-center gap-3">
              <h2 className="text-base font-semibold tracking-normal text-slate-950">
                客户列表
              </h2>
              {isReloading ? (
                <Loader2 className="h-4 w-4 animate-spin text-slate-400" aria-hidden="true" />
              ) : null}
            </div>
            <p className="mt-1 text-sm text-slate-500">
              共 {guests.length} 位客户，当前显示 {filteredGuests.length} 位。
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
              placeholder="搜索姓名、手机号或身份证号"
              className="pl-9"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[1080px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-6 py-3 font-medium">客户姓名</th>
                <th className="px-6 py-3 font-medium">手机号</th>
                <th className="px-6 py-3 font-medium">身份证号</th>
                <th className="px-6 py-3 font-medium">性别</th>
                <th className="px-6 py-3 font-medium">会员等级</th>
                <th className="px-6 py-3 font-medium">客户来源</th>
                <th className="px-6 py-3 font-medium">最近入住</th>
                <th className="px-6 py-3 text-right font-medium">消费金额</th>
                <th className="px-6 py-3 text-right font-medium">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredGuests.map((guest) => (
                <tr key={guest.guestId} className="bg-white">
                  <td className="px-6 py-4 font-semibold text-slate-950">
                    {guest.guestName}
                  </td>
                  <td className="px-6 py-4 text-slate-600">{guest.phone || "-"}</td>
                  <td className="px-6 py-4 text-slate-600">
                    {guest.idCardNo || "-"}
                  </td>
                  <td className="px-6 py-4 text-slate-600">
                    {getOptionLabel(guest.gender, genderOptions)}
                  </td>
                  <td className="px-6 py-4">
                    <MemberBadge value={guest.memberLevel} />
                  </td>
                  <td className="px-6 py-4 text-slate-600">
                    {getOptionLabel(guest.source, sourceOptions)}
                  </td>
                  <td className="px-6 py-4 text-slate-600">
                    {formatDateTime(guest.lastCheckInAt)}
                  </td>
                  <td className="px-6 py-4 text-right font-medium text-slate-950">
                    {formatCurrency(guest.totalConsumption)}
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex justify-end gap-2">
                      <Button asChild type="button" variant="outline" size="sm" className="gap-2">
                        <Link href={`/guests/${guest.guestId}`}>
                          <Eye className="h-4 w-4" aria-hidden="true" />
                          详情
                        </Link>
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="gap-2"
                        onClick={() => openEditForm(guest)}
                      >
                        <Edit className="h-4 w-4" aria-hidden="true" />
                        编辑
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="gap-2 text-destructive hover:text-destructive"
                        onClick={() => handleDelete(guest)}
                        disabled={deletingGuestId === guest.guestId}
                      >
                        {deletingGuestId === guest.guestId ? (
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        ) : (
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        )}
                        删除
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
              {filteredGuests.length === 0 ? (
                <tr>
                  <td className="px-6 py-12 text-center text-slate-500" colSpan={9}>
                    <UserRound className="mx-auto h-10 w-10 text-slate-300" aria-hidden="true" />
                    <p className="mt-3 text-sm">暂无客户数据</p>
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>

      {isFormOpen ? (
        <section className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 px-4 py-6">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-lg bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-lg font-semibold tracking-normal text-slate-950">
                  {editingGuest ? "编辑客户" : "新增客户"}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  手机号和身份证号用于入住、预订时自动关联客户档案。
                </p>
              </div>
              <Button type="button" variant="ghost" size="icon" onClick={closeForm}>
                <X className="h-5 w-5" aria-hidden="true" />
              </Button>
            </div>

            <form className="space-y-5 px-6 py-5" onSubmit={form.handleSubmit(onSubmit)}>
              <div className="grid gap-4 md:grid-cols-2">
                <FormField label="客户姓名" error={form.formState.errors.guestName?.message}>
                  <Input placeholder="例如 张三" {...form.register("guestName")} />
                </FormField>
                <FormField label="手机号" error={form.formState.errors.phone?.message}>
                  <Input placeholder="例如 13800000000" {...form.register("phone")} />
                </FormField>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <FormField label="身份证号" error={form.formState.errors.idCardNo?.message}>
                  <Input placeholder="可填写证件号" {...form.register("idCardNo")} />
                </FormField>
                <FormField label="性别" error={form.formState.errors.gender?.message}>
                  <select
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    {...form.register("gender")}
                  >
                    {genderOptions.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </FormField>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <FormField
                  label="会员等级"
                  error={form.formState.errors.memberLevel?.message}
                >
                  <select
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    {...form.register("memberLevel")}
                  >
                    {memberLevelOptions.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </FormField>
                <FormField label="客户来源" error={form.formState.errors.source?.message}>
                  <select
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    {...form.register("source")}
                  >
                    {sourceOptions.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </FormField>
              </div>

              <FormField label="备注" error={form.formState.errors.remark?.message}>
                <textarea
                  rows={4}
                  placeholder="可填写客户偏好、特殊说明或内部备注"
                  className="flex w-full resize-none rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  {...form.register("remark")}
                />
              </FormField>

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

function SummaryCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
      <p className="text-sm font-medium text-slate-500">{label}</p>
      <p className="mt-4 text-2xl font-semibold tracking-normal text-slate-950">
        {value}
      </p>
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
  children: ReactNode;
}) {
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      {children}
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </div>
  );
}

function MemberBadge({ value }: { value: string }) {
  const isRegular = value === "REGULAR";

  return (
    <span
      className={cn(
        "inline-flex rounded-md px-2 py-1 text-xs font-medium ring-1 ring-inset",
        isRegular
          ? "bg-slate-100 text-slate-700 ring-slate-200"
          : "bg-amber-50 text-amber-700 ring-amber-200"
      )}
    >
      {getOptionLabel(value, memberLevelOptions)}
    </span>
  );
}

function normalizeOption<TValue extends string>(
  value: string,
  options: Array<{ value: TValue; label: string }>,
  fallback: TValue
) {
  return options.some((option) => option.value === value) ? value : fallback;
}

function getOptionLabel<TValue extends string>(
  value: string,
  options: Array<{ value: TValue; label: string }>
) {
  return options.find((option) => option.value === value)?.label ?? value;
}

function formatCurrency(value: number) {
  return new Intl.NumberFormat("zh-CN", {
    style: "currency",
    currency: "CNY",
    maximumFractionDigits: 2
  }).format(value);
}

function formatDateTime(value: string | null) {
  if (!value) {
    return "-";
  }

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
