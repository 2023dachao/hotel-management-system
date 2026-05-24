"use client";

import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import {
  Eye,
  Filter,
  History,
  Loader2,
  RotateCcw,
  Search,
  X
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  operationModuleOptions,
  operationTypeOptions,
  type OperationModuleCode,
  type OperationTypeCode
} from "@/lib/operation-log-constants";
import { cn } from "@/lib/utils";

type OperationLogItem = {
  operationLogId: string;
  hotelId: string | null;
  hotelName: string | null;
  employeeId: string | null;
  employeeName: string | null;
  employeeRoles: string | null;
  moduleCode: string;
  moduleName: string;
  operationType: string;
  operationTypeLabel: string;
  operationObject: string | null;
  operationContent: string;
  ipAddress: string | null;
  remark: string | null;
  createdAt: string;
};

type EmployeeOption = {
  employeeId: string;
  employeeName: string;
  loginName: string;
};

type OperationLogsClientProps = {
  initialLogs: OperationLogItem[];
  employees: EmployeeOption[];
  endpoint?: string;
  eyebrow?: string;
  title?: string;
  description?: string;
  platformMode?: boolean;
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

export function OperationLogsClient({
  initialLogs,
  employees,
  endpoint = "/api/operation-logs",
  eyebrow = "系统审计",
  title = "操作日志",
  description = "查看登录、房间、房型、入住、退房、预订、客户、员工、财务和系统设置等关键操作。",
  platformMode = false
}: OperationLogsClientProps) {
  const [logs, setLogs] = useState(initialLogs);
  const [employeeId, setEmployeeId] = useState("");
  const [moduleCode, setModuleCode] = useState<OperationModuleCode | "">("");
  const [operationType, setOperationType] = useState<OperationTypeCode | "">("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [keyword, setKeyword] = useState("");
  const [selectedLog, setSelectedLog] = useState<OperationLogItem | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);

  const moduleOptions = useMemo(() => {
    return operationModuleOptions.filter((module) => {
      if (platformMode) {
        return module.value === "auth" || module.value.startsWith("platform-");
      }

      return !module.value.startsWith("platform-");
    });
  }, [platformMode]);

  const filteredLogs = useMemo(() => {
    const normalizedKeyword = keyword.trim().toLowerCase();

    if (!normalizedKeyword) {
      return logs;
    }

    return logs.filter((log) =>
      [
        log.hotelName ?? (log.hotelId ? null : "平台"),
        log.employeeName,
        log.employeeRoles,
        log.moduleName,
        log.operationTypeLabel,
        log.operationObject,
        log.operationContent,
        log.ipAddress,
        log.remark
      ]
        .filter(Boolean)
        .some((value) =>
          String(value).toLowerCase().includes(normalizedKeyword)
        )
    );
  }, [keyword, logs]);

  const summary = useMemo(() => {
    const employeeCount = new Set(
      logs.map((log) => log.employeeId ?? log.employeeName).filter(Boolean)
    ).size;
    const moduleCount = new Set(logs.map((log) => log.moduleCode)).size;
    const hotelCount = new Set(
      logs.map((log) => log.hotelId ?? "platform").filter(Boolean)
    ).size;

    return {
      total: logs.length,
      employeeCount,
      moduleCount,
      hotelCount,
      latestAt: logs[0]?.createdAt ?? null
    };
  }, [logs]);

  async function loadLogs(nextFilters?: {
    employeeId?: string;
    moduleCode?: OperationModuleCode | "";
    operationType?: OperationTypeCode | "";
    startDate?: string;
    endDate?: string;
  }) {
    setIsLoading(true);
    setNotice(null);

    const actualFilters = {
      employeeId,
      moduleCode,
      operationType,
      startDate,
      endDate,
      ...nextFilters
    };

    try {
      const params = new URLSearchParams();

      if (actualFilters.employeeId) {
        params.set("employeeId", actualFilters.employeeId);
      }

      if (actualFilters.moduleCode) {
        params.set("moduleCode", actualFilters.moduleCode);
      }

      if (actualFilters.operationType) {
        params.set("operationType", actualFilters.operationType);
      }

      if (actualFilters.startDate) {
        params.set("startDate", actualFilters.startDate);
      }

      if (actualFilters.endDate) {
        params.set("endDate", actualFilters.endDate);
      }

      const response = await fetch(`${endpoint}?${params.toString()}`, {
        method: "GET",
        cache: "no-store"
      });
      const result = await parseApiResponse<{
        items: OperationLogItem[];
        employees: EmployeeOption[];
      }>(response);

      if (!response.ok || !result.success || !result.data) {
        throw new Error(getApiErrorMessage(result));
      }

      setLogs(result.data.items);
      setNotice({
        type: "success",
        message: "操作日志已刷新"
      });
    } catch (error) {
      setNotice({
        type: "error",
        message: error instanceof Error ? error.message : "刷新操作日志失败"
      });
    } finally {
      setIsLoading(false);
    }
  }

  async function resetFilters() {
    setEmployeeId("");
    setModuleCode("");
    setOperationType("");
    setStartDate("");
    setEndDate("");
    setKeyword("");
    await loadLogs({
      employeeId: "",
      moduleCode: "",
      operationType: "",
      startDate: "",
      endDate: ""
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div>
          <p className="text-sm font-medium text-slate-500">{eyebrow}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-normal text-slate-950">
            {title}
          </h1>
          <p className="mt-2 text-sm text-slate-500">{description}</p>
        </div>
        <Button
          type="button"
          variant="outline"
          className="gap-2"
          onClick={() => loadLogs()}
          disabled={isLoading}
        >
          {isLoading ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Filter className="h-4 w-4" aria-hidden="true" />
          )}
          应用筛选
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

      <div className="grid gap-4 md:grid-cols-5">
        <MetricCard label="日志总数" value={summary.total.toString()} />
        <MetricCard label="涉及员工" value={summary.employeeCount.toString()} />
        <MetricCard label="涉及酒店" value={summary.hotelCount.toString()} />
        <MetricCard label="涉及模块" value={summary.moduleCount.toString()} />
        <MetricCard
          label="最近操作"
          value={summary.latestAt ? formatDateTime(summary.latestAt) : "-"}
        />
      </div>

      <section className="rounded-lg border border-slate-200 bg-white shadow-sm">
        <div className="grid gap-4 border-b border-slate-200 p-5 lg:grid-cols-6">
          <FormField label="员工">
            <select
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              value={employeeId}
              onChange={(event) => setEmployeeId(event.target.value)}
            >
              <option value="">全部员工</option>
              {employees.map((employee) => (
                <option key={employee.employeeId} value={employee.employeeId}>
                  {employee.employeeName} / {employee.loginName}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="模块">
            <select
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              value={moduleCode}
              onChange={(event) =>
                setModuleCode(event.target.value as OperationModuleCode | "")
              }
            >
              <option value="">全部模块</option>
              {moduleOptions.map((module) => (
                <option key={module.value} value={module.value}>
                  {module.label}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="操作类型">
            <select
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              value={operationType}
              onChange={(event) =>
                setOperationType(event.target.value as OperationTypeCode | "")
              }
            >
              <option value="">全部类型</option>
              {operationTypeOptions.map((type) => (
                <option key={type.value} value={type.value}>
                  {type.label}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="开始日期">
            <Input
              type="date"
              value={startDate}
              onChange={(event) => setStartDate(event.target.value)}
            />
          </FormField>
          <FormField label="结束日期">
            <Input
              type="date"
              value={endDate}
              onChange={(event) => setEndDate(event.target.value)}
            />
          </FormField>
          <div className="flex items-end gap-2">
            <Button
              type="button"
              variant="outline"
              className="w-full gap-2"
              onClick={resetFilters}
              disabled={isLoading}
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              重置
            </Button>
          </div>
        </div>

        <div className="border-b border-slate-200 p-5">
          <div className="relative max-w-md">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <Input
              className="pl-9"
              placeholder="搜索酒店、员工、内容、对象、IP 或备注"
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[1900px] table-fixed text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-normal text-slate-500">
              <tr>
                <th className="w-[160px] min-w-[160px] whitespace-nowrap px-5 py-3 font-medium">操作时间</th>
                <th className="w-[160px] min-w-[160px] whitespace-nowrap px-5 py-3 font-medium">操作员工</th>
                <th className="w-[140px] min-w-[140px] whitespace-nowrap px-5 py-3 font-medium">员工角色</th>
                <th className="w-[160px] min-w-[160px] whitespace-nowrap px-5 py-3 font-medium">所属酒店</th>
                <th className="w-[140px] min-w-[140px] whitespace-nowrap px-5 py-3 font-medium">模块</th>
                <th className="w-[120px] min-w-[120px] whitespace-nowrap px-5 py-3 font-medium">操作类型</th>
                <th className="w-[180px] min-w-[180px] whitespace-nowrap px-5 py-3 font-medium">操作对象</th>
                <th className="w-[300px] min-w-[300px] whitespace-nowrap px-5 py-3 font-medium">操作内容</th>
                <th className="w-[120px] min-w-[120px] whitespace-nowrap px-5 py-3 font-medium">IP 地址</th>
                <th className="w-[220px] min-w-[220px] whitespace-nowrap px-5 py-3 font-medium">备注</th>
                <th className="w-[100px] min-w-[100px] whitespace-nowrap px-5 py-3 font-medium">详情</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredLogs.map((log) => (
                <tr key={log.operationLogId} className="align-top">
                  <LogCell
                    className="w-[160px] min-w-[160px] text-slate-700"
                    value={formatDateTime(log.createdAt)}
                  />
                  <LogCell
                    className="w-[160px] min-w-[160px] font-medium text-slate-950"
                    value={log.employeeName}
                  />
                  <LogCell
                    className="w-[140px] min-w-[140px] text-slate-600"
                    value={log.employeeRoles}
                  />
                  <LogCell
                    className="w-[160px] min-w-[160px] text-slate-600"
                    value={formatHotel(log)}
                  />
                  <LogCell
                    className="w-[140px] min-w-[140px] text-slate-600"
                    value={log.moduleName}
                  />
                  <td
                    className="w-[120px] min-w-[120px] px-5 py-4 align-top"
                    title={log.operationTypeLabel}
                  >
                    <span className="inline-flex max-w-full rounded-md bg-slate-100 px-2 py-1 text-xs font-medium text-slate-700 ring-1 ring-inset ring-slate-200">
                      <span className="truncate whitespace-nowrap">
                        {log.operationTypeLabel}
                      </span>
                    </span>
                  </td>
                  <LogCell
                    className="w-[180px] min-w-[180px] text-slate-600"
                    value={log.operationObject}
                  />
                  <LogCell
                    className="w-[300px] min-w-[300px] text-slate-700"
                    value={log.operationContent}
                  />
                  <LogCell
                    className="w-[120px] min-w-[120px] text-slate-600"
                    value={log.ipAddress}
                  />
                  <LogCell
                    className="w-[220px] min-w-[220px] text-slate-600"
                    value={log.remark}
                  />
                  <td className="w-[100px] min-w-[100px] whitespace-nowrap px-5 py-4 align-top">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="gap-2"
                      onClick={() => setSelectedLog(log)}
                    >
                      <Eye className="h-4 w-4" aria-hidden="true" />
                      查看
                    </Button>
                  </td>
                </tr>
              ))}
              {filteredLogs.length === 0 ? (
                <tr>
                  <td className="px-6 py-12 text-center text-slate-500" colSpan={11}>
                    <History
                      className="mx-auto h-10 w-10 text-slate-300"
                      aria-hidden="true"
                    />
                    <p className="mt-3 text-sm">暂无操作日志</p>
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>

      {selectedLog ? (
        <section className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 px-4 py-6">
          <div className="max-h-[calc(100vh-48px)] w-full max-w-2xl overflow-y-auto rounded-lg bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-lg font-semibold tracking-normal text-slate-950">
                  操作日志详情
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {formatDateTime(selectedLog.createdAt)}
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setSelectedLog(null)}
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </Button>
            </div>
            <div className="grid gap-4 px-6 py-5 md:grid-cols-2">
              <DetailItem label="操作员工" value={selectedLog.employeeName} />
              <DetailItem label="员工角色" value={selectedLog.employeeRoles} />
              <DetailItem label="所属酒店" value={formatHotel(selectedLog)} />
              <DetailItem label="操作模块" value={selectedLog.moduleName} />
              <DetailItem
                label="操作类型"
                value={selectedLog.operationTypeLabel}
              />
              <DetailItem label="操作对象" value={selectedLog.operationObject} />
              <DetailItem label="IP 地址" value={selectedLog.ipAddress} />
              <DetailItem label="操作时间" value={formatDateTime(selectedLog.createdAt)} />
              <div className="md:col-span-2">
                <DetailItem
                  label="操作内容"
                  value={selectedLog.operationContent}
                />
              </div>
              <div className="md:col-span-2">
                <DetailItem label="备注" value={selectedLog.remark} />
              </div>
            </div>
          </div>
        </section>
      ) : null}
    </div>
  );
}

function MetricCard({ label, value }: { label: string; value: string }) {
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
  children
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      {children}
    </div>
  );
}

function LogCell({
  className,
  value
}: {
  className: string;
  value?: string | null;
}) {
  const displayValue = value || "-";

  return (
    <td className={cn("px-5 py-4 align-top", className)} title={displayValue}>
      <div className="truncate whitespace-nowrap">{displayValue}</div>
    </td>
  );
}

function DetailItem({
  label,
  value
}: {
  label: string;
  value?: string | null;
}) {
  return (
    <div className="rounded-md bg-slate-50 px-4 py-3">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className="mt-2 whitespace-pre-wrap break-words text-sm text-slate-900">
        {value || "-"}
      </p>
    </div>
  );
}

function formatHotel(log: OperationLogItem) {
  return log.hotelName ?? (log.hotelId ? "未知酒店" : "平台");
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
  return fieldMessage ?? result.error?.message ?? "刷新操作日志失败";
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
