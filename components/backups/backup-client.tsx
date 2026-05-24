"use client";

import { useMemo, useState } from "react";
import type { ChangeEvent, ReactNode } from "react";
import {
  AlertTriangle,
  DatabaseBackup,
  Download,
  FileCheck2,
  Loader2,
  RotateCcw,
  Upload
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

type BackupCounts = Record<string, number>;

type HotelBackupOverview = {
  hotel: {
    id: string;
    name: string;
    status: string;
  } | null;
  counts: BackupCounts;
  lastBackupAt: string | null;
};

type PlatformBackupOverview = {
  hotelId: string;
  hotelName: string;
  status: string;
  counts: BackupCounts;
  lastBackupAt: string | null;
};

type HotelOption = {
  hotelId: string;
  hotelName: string;
};

type BackupClientProps = {
  mode: "hotel" | "platform";
  overview: HotelBackupOverview | PlatformBackupOverview[];
  hotels?: HotelOption[];
  canExport: boolean;
  canValidate: boolean;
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

type ValidationResult = {
  ok: boolean;
  errors: string[];
  warnings: string[];
  summary: BackupCounts;
  writeApplied: boolean;
};

type Notice = {
  type: "success" | "error";
  message: string;
} | null;

const confirmationText = "我已了解恢复风险";

const countLabels: Record<string, string> = {
  hotelSetting: "酒店设置",
  roomTypes: "房型",
  rooms: "房间",
  employees: "员工",
  guests: "客户",
  reservations: "预订记录",
  checkIns: "入住记录",
  checkOuts: "退房记录",
  financeTransactions: "财务流水",
  depositTransactions: "押金流水",
  operationLogs: "操作日志"
};

export function BackupClient({
  mode,
  overview,
  hotels = [],
  canExport,
  canValidate
}: BackupClientProps) {
  const firstHotelId =
    mode === "platform" ? hotels[0]?.hotelId ?? "" : getHotelOverview(overview).hotel?.id ?? "";
  const [selectedHotelId, setSelectedHotelId] = useState(firstHotelId);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [backupPayload, setBackupPayload] = useState<unknown>(null);
  const [fileName, setFileName] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [validationResult, setValidationResult] = useState<ValidationResult | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [isValidating, setIsValidating] = useState(false);

  const platformRows = mode === "platform" && Array.isArray(overview) ? overview : [];
  const hotelOverview = getHotelOverview(overview);
  const selectedHotelName = useMemo(() => {
    if (mode === "platform") {
      return hotels.find((hotel) => hotel.hotelId === selectedHotelId)?.hotelName ?? "";
    }

    return hotelOverview.hotel?.name ?? "";
  }, [hotelOverview.hotel?.name, hotels, mode, selectedHotelId]);

  function exportBackup() {
    if (!canExport) {
      return;
    }

    const params = new URLSearchParams();

    if (startDate) {
      params.set("startDate", startDate);
    }

    if (endDate) {
      params.set("endDate", endDate);
    }

    if (mode === "platform") {
      if (!selectedHotelId) {
        setNotice({
          type: "error",
          message: "请先选择要备份的酒店"
        });
        return;
      }

      params.set("hotelId", selectedHotelId);
    }

    const endpoint =
      mode === "platform" ? "/api/platform/backups/export" : "/api/backups/export";
    window.location.href = `${endpoint}?${params.toString()}`;
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    setValidationResult(null);
    setNotice(null);

    if (!file) {
      setBackupPayload(null);
      setFileName("");
      return;
    }

    try {
      const text = await file.text();
      setBackupPayload(JSON.parse(text));
      setFileName(file.name);
      setNotice({
        type: "success",
        message: "备份文件已读取，请完成风险确认后执行预检"
      });
    } catch {
      setBackupPayload(null);
      setFileName(file.name);
      setNotice({
        type: "error",
        message: "备份文件不是有效 JSON"
      });
    }
  }

  async function validateRestore() {
    if (!canValidate || !backupPayload) {
      setNotice({
        type: "error",
        message: "请先选择备份 JSON 文件"
      });
      return;
    }

    if (confirmation !== confirmationText) {
      setNotice({
        type: "error",
        message: `请完整输入“${confirmationText}”`
      });
      return;
    }

    if (mode === "platform" && !selectedHotelId) {
      setNotice({
        type: "error",
        message: "请先选择目标酒店"
      });
      return;
    }

    setIsValidating(true);
    setNotice(null);

    try {
      const endpoint =
        mode === "platform" ? "/api/platform/backups/validate" : "/api/backups/validate";
      const payload =
        mode === "platform"
          ? {
              targetHotelId: selectedHotelId,
              confirmation,
              backup: backupPayload
            }
          : {
              confirmation,
              backup: backupPayload
            };
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
      });
      const result = await parseApiResponse<ValidationResult>(response);

      if (!response.ok || !result.success || !result.data) {
        throw new Error(getApiErrorMessage(result));
      }

      setValidationResult(result.data);
      setNotice({
        type: result.data.ok ? "success" : "error",
        message: result.data.ok
          ? "恢复预检通过，未写入正式数据"
          : "恢复预检失败，未写入正式数据"
      });
    } catch (error) {
      setNotice({
        type: "error",
        message: error instanceof Error ? error.message : "恢复预检失败"
      });
    } finally {
      setIsValidating(false);
    }
  }

  function resetFilters() {
    setStartDate("");
    setEndDate("");
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <p className="text-sm font-medium text-primary">
            {mode === "platform" ? "平台数据安全" : "酒店数据安全"}
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-normal text-slate-950">
            数据备份与恢复预检
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            备份文件按酒店隔离导出。恢复功能当前只做风险确认和 hotelId 校验，不会覆盖正式数据。
          </p>
        </div>
        <Button
          type="button"
          className="gap-2"
          onClick={exportBackup}
          disabled={!canExport || (mode === "platform" && !selectedHotelId)}
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          导出 JSON 备份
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

      {mode === "platform" ? (
        <PlatformOverview rows={platformRows} />
      ) : (
        <HotelOverview overview={hotelOverview} />
      )}

      <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-2">
          <DatabaseBackup className="h-4 w-4 text-slate-500" aria-hidden="true" />
          <h2 className="text-base font-semibold tracking-normal text-slate-950">
            导出范围
          </h2>
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-5">
          {mode === "platform" ? (
            <div className="space-y-2 xl:col-span-2">
              <Label htmlFor="backupHotelId">目标酒店</Label>
              <select
                id="backupHotelId"
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                value={selectedHotelId}
                onChange={(event) => setSelectedHotelId(event.target.value)}
              >
                {hotels.map((hotel) => (
                  <option key={hotel.hotelId} value={hotel.hotelId}>
                    {hotel.hotelName}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
          <div className="space-y-2">
            <Label htmlFor="backupStartDate">开始日期</Label>
            <Input
              id="backupStartDate"
              type="date"
              value={startDate}
              onChange={(event) => setStartDate(event.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="backupEndDate">结束日期</Label>
            <Input
              id="backupEndDate"
              type="date"
              value={endDate}
              onChange={(event) => setEndDate(event.target.value)}
            />
          </div>
          <div className="flex items-end gap-2">
            <Button
              type="button"
              variant="outline"
              className="gap-2"
              onClick={resetFilters}
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              重置
            </Button>
          </div>
        </div>
        <p className="mt-3 text-xs text-slate-500">
          日期范围用于预订、入住、退房、财务流水、押金流水和操作日志；酒店设置、房型、房间、员工、客户会完整导出，保证备份文件上下文完整。
        </p>
      </section>

      <section className="rounded-lg border border-amber-200 bg-amber-50 p-5 shadow-sm">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 text-amber-700" aria-hidden="true" />
          <div>
            <h2 className="text-base font-semibold tracking-normal text-amber-950">
              恢复功能安全预检
            </h2>
            <p className="mt-2 text-sm text-amber-800">
              当前版本不执行正式恢复，不覆盖数据库。预检会校验备份格式、版本、hotelId 是否与目标酒店一致，并写入操作日志。
            </p>
          </div>
        </div>
        <div className="mt-5 grid gap-4 lg:grid-cols-3">
          <div className="space-y-2">
            <Label htmlFor="backupFile">备份 JSON 文件</Label>
            <Input
              id="backupFile"
              type="file"
              accept="application/json,.json"
              onChange={handleFileChange}
              disabled={!canValidate}
            />
            <p className="text-xs text-amber-800">{fileName || "未选择文件"}</p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="restoreConfirmation">二次确认</Label>
            <Input
              id="restoreConfirmation"
              value={confirmation}
              onChange={(event) => setConfirmation(event.target.value)}
              placeholder={confirmationText}
              disabled={!canValidate}
            />
          </div>
          <div className="flex items-end">
            <Button
              type="button"
              variant="outline"
              className="gap-2 bg-white"
              onClick={validateRestore}
              disabled={!canValidate || isValidating}
            >
              {isValidating ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <FileCheck2 className="h-4 w-4" aria-hidden="true" />
              )}
              执行恢复预检
            </Button>
          </div>
        </div>
      </section>

      {validationResult ? (
        <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2">
            <Upload className="h-4 w-4 text-slate-500" aria-hidden="true" />
            <h2 className="text-base font-semibold tracking-normal text-slate-950">
              预检结果
            </h2>
          </div>
          <div className="mt-4 grid gap-4 lg:grid-cols-3">
            <ResultBlock
              label="校验状态"
              value={validationResult.ok ? "通过" : "失败"}
              tone={validationResult.ok ? "success" : "error"}
            />
            <ResultBlock
              label="是否写入数据库"
              value={validationResult.writeApplied ? "是" : "否"}
            />
            <ResultBlock label="目标酒店" value={selectedHotelName || "-"} />
          </div>
          <div className="mt-5 grid gap-5 lg:grid-cols-3">
            <ListBlock title="错误" items={validationResult.errors} tone="error" />
            <ListBlock title="提醒" items={validationResult.warnings} />
            <div>
              <h3 className="text-sm font-semibold text-slate-950">数据摘要</h3>
              <div className="mt-3 space-y-2 text-sm text-slate-600">
                {Object.entries(validationResult.summary).map(([key, value]) => (
                  <div key={key} className="flex justify-between gap-4">
                    <span>{countLabels[key] ?? key}</span>
                    <span className="font-medium text-slate-950">{value}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      ) : null}
    </div>
  );
}

function HotelOverview({ overview }: { overview: HotelBackupOverview }) {
  return (
    <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      <MetricCard label="当前酒店" value={overview.hotel?.name ?? "-"} />
      <MetricCard label="房间数量" value={String(overview.counts.rooms ?? 0)} />
      <MetricCard label="客户数量" value={String(overview.counts.guests ?? 0)} />
      <MetricCard
        label="最近备份"
        value={overview.lastBackupAt ? formatDateTime(overview.lastBackupAt) : "-"}
      />
    </section>
  );
}

function PlatformOverview({ rows }: { rows: PlatformBackupOverview[] }) {
  const totals = rows.reduce(
    (result, row) => {
      result.hotels += 1;
      result.rooms += row.counts.rooms ?? 0;
      result.guests += row.counts.guests ?? 0;
      result.financeTransactions += row.counts.financeTransactions ?? 0;
      return result;
    },
    {
      hotels: 0,
      rooms: 0,
      guests: 0,
      financeTransactions: 0
    }
  );

  return (
    <section className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="酒店数量" value={String(totals.hotels)} />
        <MetricCard label="房间数量" value={String(totals.rooms)} />
        <MetricCard label="客户数量" value={String(totals.guests)} />
        <MetricCard
          label="财务流水"
          value={String(totals.financeTransactions)}
        />
      </div>
      <div className="rounded-lg border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-6 py-4">
          <h2 className="text-base font-semibold tracking-normal text-slate-950">
            全平台备份概览
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            平台超级管理员可选择指定酒店导出备份，不会把不同酒店数据混合在同一个酒店备份文件中。
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-6 py-3 font-medium">酒店</th>
                <th className="px-6 py-3 text-right font-medium">员工</th>
                <th className="px-6 py-3 text-right font-medium">房间</th>
                <th className="px-6 py-3 text-right font-medium">客户</th>
                <th className="px-6 py-3 text-right font-medium">预订</th>
                <th className="px-6 py-3 text-right font-medium">入住</th>
                <th className="px-6 py-3 text-right font-medium">财务流水</th>
                <th className="px-6 py-3 font-medium">最近备份</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {rows.map((row) => (
                <tr key={row.hotelId} className="bg-white">
                  <td className="px-6 py-4 font-medium text-slate-950">
                    {row.hotelName}
                  </td>
                  <td className="px-6 py-4 text-right text-slate-600">
                    {row.counts.employees ?? 0}
                  </td>
                  <td className="px-6 py-4 text-right text-slate-600">
                    {row.counts.rooms ?? 0}
                  </td>
                  <td className="px-6 py-4 text-right text-slate-600">
                    {row.counts.guests ?? 0}
                  </td>
                  <td className="px-6 py-4 text-right text-slate-600">
                    {row.counts.reservations ?? 0}
                  </td>
                  <td className="px-6 py-4 text-right text-slate-600">
                    {row.counts.checkIns ?? 0}
                  </td>
                  <td className="px-6 py-4 text-right text-slate-600">
                    {row.counts.financeTransactions ?? 0}
                  </td>
                  <td className="px-6 py-4 text-slate-600">
                    {row.lastBackupAt ? formatDateTime(row.lastBackupAt) : "-"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

function MetricCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
      <p className="text-sm font-medium text-slate-500">{label}</p>
      <p className="mt-4 truncate text-2xl font-semibold tracking-normal text-slate-950">
        {value}
      </p>
    </div>
  );
}

function ResultBlock({
  label,
  value,
  tone
}: {
  label: string;
  value: string;
  tone?: "success" | "error";
}) {
  return (
    <div className="rounded-md border border-slate-200 bg-slate-50 px-4 py-3">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p
        className={cn(
          "mt-2 text-sm font-semibold",
          tone === "success" && "text-emerald-700",
          tone === "error" && "text-rose-700",
          !tone && "text-slate-950"
        )}
      >
        {value}
      </p>
    </div>
  );
}

function ListBlock({
  title,
  items,
  tone
}: {
  title: string;
  items: string[];
  tone?: "error";
}) {
  return (
    <div>
      <h3 className="text-sm font-semibold text-slate-950">{title}</h3>
      <div
        className={cn(
          "mt-3 rounded-md border px-4 py-3 text-sm",
          tone === "error"
            ? "border-rose-200 bg-rose-50 text-rose-700"
            : "border-slate-200 bg-slate-50 text-slate-600"
        )}
      >
        {items.length > 0 ? (
          <ul className="space-y-2">
            {items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        ) : (
          <p>无</p>
        )}
      </div>
    </div>
  );
}

function getHotelOverview(
  overview: BackupClientProps["overview"]
): HotelBackupOverview {
  if (Array.isArray(overview)) {
    return {
      hotel: null,
      counts: {},
      lastBackupAt: null
    };
  }

  return overview;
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

function getApiErrorMessage<T>(result: ApiResult<T>) {
  const fieldMessage = result.error?.fields?.[0]?.message;
  return fieldMessage ?? result.error?.message ?? "请求失败";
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
