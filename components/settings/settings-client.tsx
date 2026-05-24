"use client";

import { useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Building2, Loader2, ReceiptText, Save, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { SerializedHotelSettings } from "@/lib/settings-api";
import { cn } from "@/lib/utils";

type Notice = {
  type: "success" | "error";
  message: string;
} | null;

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

export function SettingsClient({
  initialSettings,
  canUpdate
}: {
  initialSettings: SerializedHotelSettings;
  canUpdate: boolean;
}) {
  const router = useRouter();
  const [settings, setSettings] = useState(initialSettings);
  const [notice, setNotice] = useState<Notice>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  function updateField<K extends keyof SerializedHotelSettings>(
    key: K,
    value: SerializedHotelSettings[K]
  ) {
    setSettings((current) => ({
      ...current,
      [key]: value
    }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!canUpdate) {
      return;
    }

    setIsSubmitting(true);
    setNotice(null);

    try {
      const payload = buildSettingsPayload(settings);
      const response = await fetch("/api/settings", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
      });
      const result = (await response.json()) as ApiResult<SerializedHotelSettings>;

      if (!response.ok || !result.success || !result.data) {
        const fieldMessage = formatFieldErrors(result.error?.fields);
        throw new Error(
          fieldMessage || result.error?.message || "系统设置保存失败"
        );
      }

      setSettings(result.data);
      setNotice({
        type: "success",
        message: "系统设置已保存"
      });
      router.refresh();
    } catch (error) {
      setNotice({
        type: "error",
        message: error instanceof Error ? error.message : "系统设置保存失败"
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <p className="text-sm font-medium text-primary">系统设置</p>
          <h1 className="mt-2 text-2xl font-semibold tracking-normal text-slate-950">
            酒店系统设置
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            当前设置只作用于本酒店，不会影响其他酒店租户。
          </p>
        </div>
        <div className="rounded-md border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600 shadow-sm">
          最近更新：{formatDateTime(settings.updatedAt)}
        </div>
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

      {!canUpdate ? (
        <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700">
          当前账号只有查看权限，不能修改系统设置。
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="space-y-6">
        <section className="rounded-lg border border-slate-200 bg-white shadow-sm">
          <SectionHeader
            icon={<Building2 className="h-5 w-5" aria-hidden="true" />}
            title="酒店基础信息"
            description="酒店名称会同步到后台左侧标题和顶部导航。"
          />
          <div className="grid gap-4 p-6 md:grid-cols-2">
            <Field label="酒店名称" required>
              <Input
                value={settings.hotelName}
                onChange={(event) => updateField("hotelName", event.target.value)}
                disabled={!canUpdate}
                maxLength={120}
                required
              />
            </Field>
            <Field label="酒店 Logo">
              <Input
                value={settings.logoUrl ?? ""}
                onChange={(event) => updateField("logoUrl", event.target.value)}
                disabled={!canUpdate}
                placeholder="https://example.com/logo.png"
              />
            </Field>
            <Field label="酒店地址">
              <Input
                value={settings.address ?? ""}
                onChange={(event) => updateField("address", event.target.value)}
                disabled={!canUpdate}
                maxLength={500}
              />
            </Field>
            <Field label="前台电话">
              <Input
                value={settings.frontDeskPhone ?? ""}
                onChange={(event) =>
                  updateField("frontDeskPhone", event.target.value)
                }
                disabled={!canUpdate}
                maxLength={30}
              />
            </Field>
            <Field label="联系人">
              <Input
                value={settings.contactName ?? ""}
                onChange={(event) =>
                  updateField("contactName", event.target.value)
                }
                disabled={!canUpdate}
                maxLength={50}
              />
            </Field>
          </div>
        </section>

        <section className="rounded-lg border border-slate-200 bg-white shadow-sm">
          <SectionHeader
            icon={<SlidersHorizontal className="h-5 w-5" aria-hidden="true" />}
            title="业务默认值"
            description="办理入住时会自动带出默认押金和预计退房时间，前台仍可手动调整。"
          />
          <div className="grid gap-4 p-6 md:grid-cols-2 xl:grid-cols-4">
            <Field label="默认入住时间">
              <Input
                type="time"
                value={settings.defaultCheckInTime}
                onChange={(event) =>
                  updateField("defaultCheckInTime", event.target.value)
                }
                disabled={!canUpdate}
              />
            </Field>
            <Field label="默认退房时间">
              <Input
                type="time"
                value={settings.defaultCheckOutTime}
                onChange={(event) =>
                  updateField("defaultCheckOutTime", event.target.value)
                }
                disabled={!canUpdate}
              />
            </Field>
            <Field label="默认押金金额">
              <Input
                type="number"
                min="0"
                step="0.01"
                value={settings.defaultDepositAmount}
                onChange={(event) =>
                  updateField(
                    "defaultDepositAmount",
                    Number(event.target.value || 0)
                  )
                }
                disabled={!canUpdate || !settings.enableDeposit}
              />
            </Field>
            <div className="space-y-3 rounded-md border border-slate-200 bg-slate-50 p-4">
              <Toggle
                label="启用押金"
                checked={settings.enableDeposit}
                disabled={!canUpdate}
                onChange={(checked) => updateField("enableDeposit", checked)}
              />
              <Toggle
                label="启用预订"
                checked={settings.enableReservation}
                disabled={!canUpdate}
                onChange={(checked) => updateField("enableReservation", checked)}
              />
              <Toggle
                label="启用财务统计"
                checked={settings.enableFinance}
                disabled={!canUpdate}
                onChange={(checked) => updateField("enableFinance", checked)}
              />
            </div>
          </div>
        </section>

        <section className="rounded-lg border border-slate-200 bg-white shadow-sm">
          <SectionHeader
            icon={<ReceiptText className="h-5 w-5" aria-hidden="true" />}
            title="小票信息"
            description="用于后续小票、账单、收据打印展示。"
          />
          <div className="grid gap-4 p-6 md:grid-cols-2">
            <Field label="小票抬头">
              <Input
                value={settings.receiptTitle ?? ""}
                onChange={(event) =>
                  updateField("receiptTitle", event.target.value)
                }
                disabled={!canUpdate}
                maxLength={120}
              />
            </Field>
            <Field label="备注">
              <Input
                value={settings.remark ?? ""}
                onChange={(event) => updateField("remark", event.target.value)}
                disabled={!canUpdate}
                maxLength={500}
              />
            </Field>
            <div className="space-y-2 md:col-span-2">
              <Label htmlFor="receiptFooter">小票底部说明</Label>
              <textarea
                id="receiptFooter"
                value={settings.receiptFooter ?? ""}
                onChange={(event) =>
                  updateField("receiptFooter", event.target.value)
                }
                disabled={!canUpdate}
                maxLength={1000}
                rows={4}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
              />
            </div>
          </div>
        </section>

        {canUpdate ? (
          <div className="flex justify-end">
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Save className="mr-2 h-4 w-4" aria-hidden="true" />
              )}
              保存设置
            </Button>
          </div>
        ) : null}
      </form>
    </div>
  );
}

function SectionHeader({
  icon,
  title,
  description
}: {
  icon: ReactNode;
  title: string;
  description: string;
}) {
  return (
    <div className="flex items-center gap-3 border-b border-slate-200 px-6 py-4">
      <div className="flex h-10 w-10 items-center justify-center rounded-md bg-slate-100 text-slate-700">
        {icon}
      </div>
      <div>
        <h2 className="text-base font-semibold tracking-normal text-slate-950">
          {title}
        </h2>
        <p className="mt-1 text-sm text-slate-500">{description}</p>
      </div>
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

function Toggle({
  label,
  checked,
  disabled,
  onChange
}: {
  label: string;
  checked: boolean;
  disabled: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex items-center justify-between gap-4 text-sm font-medium text-slate-700">
      <span>{label}</span>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className="h-4 w-4 rounded border-slate-300"
      />
    </label>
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

function buildSettingsPayload(settings: SerializedHotelSettings) {
  return {
    hotelName: settings.hotelName.trim(),
    logoUrl: normalizeText(settings.logoUrl),
    address: normalizeText(settings.address),
    frontDeskPhone: normalizeText(settings.frontDeskPhone),
    contactName: normalizeText(settings.contactName),
    defaultCheckInTime: normalizeTime(settings.defaultCheckInTime, "14:00"),
    defaultCheckOutTime: normalizeTime(settings.defaultCheckOutTime, "12:00"),
    defaultDepositAmount: Number(settings.defaultDepositAmount),
    enableDeposit: Boolean(settings.enableDeposit),
    enableReservation: Boolean(settings.enableReservation),
    enableFinance: Boolean(settings.enableFinance),
    receiptTitle: normalizeText(settings.receiptTitle),
    receiptFooter: normalizeText(settings.receiptFooter),
    remark: normalizeText(settings.remark)
  };
}

function normalizeText(value: string | null) {
  return value?.trim() ?? "";
}

function normalizeTime(value: string, fallback: string) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : fallback;
}

function formatFieldErrors(
  fields?: Array<{
    field: string;
    message: string;
  }>
) {
  if (!fields || fields.length === 0) {
    return "";
  }

  return fields
    .map((field) => `${getFieldLabel(field.field)}：${field.message}`)
    .join("；");
}

function getFieldLabel(field: string) {
  const labelMap: Record<string, string> = {
    hotelName: "酒店名称",
    logoUrl: "酒店 Logo",
    address: "酒店地址",
    frontDeskPhone: "前台电话",
    contactName: "联系人",
    defaultCheckInTime: "默认入住时间",
    defaultCheckOutTime: "默认退房时间",
    defaultDepositAmount: "默认押金",
    enableDeposit: "是否启用押金",
    enableReservation: "是否启用预订",
    enableFinance: "是否启用财务统计",
    receiptTitle: "小票抬头",
    receiptFooter: "小票底部说明",
    remark: "备注"
  };

  return labelMap[field] ?? field;
}
