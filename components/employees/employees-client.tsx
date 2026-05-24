"use client";

import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  Edit,
  KeyRound,
  Loader2,
  Plus,
  Power,
  Search,
  UserRoundCog,
  X
} from "lucide-react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import type {
  EmployeeStatusValue,
  EmployeeUpdateFormValues
} from "@/lib/validations/employee";

type RoleOption = {
  roleId: string;
  roleName: string;
  description: string | null;
};

type EmployeeItem = {
  employeeId: string;
  employeeName: string;
  loginName: string;
  phone: string | null;
  position: string | null;
  status: EmployeeStatusValue;
  remark: string | null;
  roleId: string;
  roleName: string;
  passwordResetRequired: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
};

type EmployeeFormValues = EmployeeUpdateFormValues & {
  password?: string;
};

type EmployeesClientProps = {
  initialEmployees: EmployeeItem[];
  roles: RoleOption[];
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

const statusOptions: Array<{ value: EmployeeStatusValue; label: string }> = [
  {
    value: "ACTIVE",
    label: "启用"
  },
  {
    value: "INACTIVE",
    label: "禁用"
  }
];

const defaultValues: EmployeeFormValues = {
  employeeName: "",
  loginName: "",
  password: "",
  phone: "",
  position: "",
  roleId: "",
  status: "ACTIVE",
  remark: ""
};

export function EmployeesClient({
  initialEmployees,
  roles
}: EmployeesClientProps) {
  const router = useRouter();
  const [employees, setEmployees] = useState(initialEmployees);
  const [keyword, setKeyword] = useState("");
  const [notice, setNotice] = useState<Notice>(null);
  const [editingEmployee, setEditingEmployee] = useState<EmployeeItem | null>(null);
  const [resetTarget, setResetTarget] = useState<EmployeeItem | null>(null);
  const [resetPassword, setResetPassword] = useState("");
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isReloading, setIsReloading] = useState(false);
  const [statusChangingId, setStatusChangingId] = useState<string | null>(null);
  const [isResettingPassword, setIsResettingPassword] = useState(false);

  const form = useForm<EmployeeFormValues>({
    defaultValues
  });

  const isSubmitting = form.formState.isSubmitting;
  const isEditing = Boolean(editingEmployee);

  const filteredEmployees = useMemo(() => {
    const normalizedKeyword = keyword.trim().toLowerCase();

    if (!normalizedKeyword) {
      return employees;
    }

    return employees.filter((employee) => {
      return (
        employee.employeeName.toLowerCase().includes(normalizedKeyword) ||
        employee.loginName.toLowerCase().includes(normalizedKeyword) ||
        (employee.phone ?? "").toLowerCase().includes(normalizedKeyword) ||
        (employee.position ?? "").toLowerCase().includes(normalizedKeyword) ||
        employee.roleName.toLowerCase().includes(normalizedKeyword)
      );
    });
  }, [employees, keyword]);

  const summary = useMemo(() => {
    return {
      total: employees.length,
      active: employees.filter((employee) => employee.status === "ACTIVE").length,
      inactive: employees.filter((employee) => employee.status === "INACTIVE").length,
      roles: roles.length
    };
  }, [employees, roles.length]);

  function openCreateForm() {
    setNotice(null);
    setEditingEmployee(null);
    form.reset({
      ...defaultValues,
      roleId: roles[0]?.roleId ?? ""
    });
    setIsFormOpen(true);
  }

  function openEditForm(employee: EmployeeItem) {
    setNotice(null);
    setEditingEmployee(employee);
    form.reset({
      employeeName: employee.employeeName,
      loginName: employee.loginName,
      password: "",
      phone: employee.phone ?? "",
      position: employee.position ?? "",
      roleId: employee.roleId,
      status: employee.status,
      remark: employee.remark ?? ""
    });
    setIsFormOpen(true);
  }

  function closeForm() {
    setEditingEmployee(null);
    setIsFormOpen(false);
    form.reset(defaultValues);
  }

  async function reloadEmployees() {
    setIsReloading(true);

    try {
      const response = await fetch("/api/employees", {
        method: "GET",
        cache: "no-store"
      });
      const result = await parseApiResponse<{
        items: EmployeeItem[];
        roles: RoleOption[];
      }>(response);

      if (!response.ok || !result.success) {
        throw new Error(result.error?.message ?? "刷新员工列表失败");
      }

      setEmployees(result.data?.items ?? []);
      router.refresh();
    } finally {
      setIsReloading(false);
    }
  }

  async function onSubmit(values: EmployeeFormValues) {
    setNotice(null);

    if (!isEditing && (!values.password || values.password.length < 8)) {
      setNotice({
        type: "error",
        message: "新增员工时密码至少 8 位"
      });
      return;
    }

    const endpoint =
      isEditing && editingEmployee
        ? `/api/employees/${encodeURIComponent(editingEmployee.employeeId)}`
        : "/api/employees";
    const payload = isEditing
      ? {
          employeeName: values.employeeName,
          loginName: values.loginName,
          phone: values.phone,
          position: values.position,
          roleId: values.roleId,
          status: values.status,
          remark: values.remark
        }
      : values;

    const response = await fetch(endpoint, {
      method: isEditing ? "PATCH" : "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload)
    });
    const result = await parseApiResponse<EmployeeItem>(response);

    if (!response.ok || !result.success) {
      setNotice({
        type: "error",
        message: result.error?.message ?? "保存员工失败"
      });
      return;
    }

    await reloadEmployees();
    closeForm();
    setNotice({
      type: "success",
      message: isEditing ? "员工信息已更新" : "员工账号已创建"
    });
  }

  async function toggleEmployeeStatus(employee: EmployeeItem) {
    if (employee.loginName === "admin" && employee.status === "ACTIVE") {
      setNotice({
        type: "error",
        message: "系统管理员账号 admin 不能被禁用"
      });
      return;
    }

    const nextStatus: EmployeeStatusValue =
      employee.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
    const confirmed = window.confirm(
      `确认${nextStatus === "ACTIVE" ? "启用" : "禁用"}员工 ${employee.employeeName}？`
    );

    if (!confirmed) {
      return;
    }

    setStatusChangingId(employee.employeeId);
    setNotice(null);

    try {
      const response = await fetch(
        `/api/employees/${encodeURIComponent(employee.employeeId)}/status`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            status: nextStatus
          })
        }
      );
      const result = await parseApiResponse<EmployeeItem>(response);

      if (!response.ok || !result.success) {
        setNotice({
          type: "error",
          message: result.error?.message ?? "员工状态更新失败"
        });
        return;
      }

      await reloadEmployees();
      setNotice({
        type: "success",
        message: `员工已${nextStatus === "ACTIVE" ? "启用" : "禁用"}`
      });
    } finally {
      setStatusChangingId(null);
    }
  }

  async function submitResetPassword() {
    if (!resetTarget) {
      return;
    }

    if (resetPassword.length < 8) {
      setNotice({
        type: "error",
        message: "新密码至少 8 位"
      });
      return;
    }

    setIsResettingPassword(true);
    setNotice(null);

    try {
      const response = await fetch(
        `/api/employees/${encodeURIComponent(resetTarget.employeeId)}/password`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            password: resetPassword
          })
        }
      );
      const result = await parseApiResponse<{ passwordReset: boolean }>(response);

      if (!response.ok || !result.success) {
        setNotice({
          type: "error",
          message: result.error?.message ?? "重置密码失败"
        });
        return;
      }

      setResetTarget(null);
      setResetPassword("");
      await reloadEmployees();
      setNotice({
        type: "success",
        message: "员工密码已重置"
      });
    } finally {
      setIsResettingPassword(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <p className="text-sm font-medium text-primary">员工管理</p>
          <h1 className="mt-2 text-2xl font-semibold tracking-normal text-slate-950">
            员工账号
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            管理员工登录账号、岗位、角色、启用状态和密码重置。
          </p>
        </div>
        <Button type="button" className="gap-2" onClick={openCreateForm}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          新增员工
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
        <MetricCard label="员工总数" value={`${summary.total} 人`} helper="全部员工账号" />
        <MetricCard label="启用员工" value={`${summary.active} 人`} helper="允许登录系统" />
        <MetricCard label="禁用员工" value={`${summary.inactive} 人`} helper="禁止登录系统" />
        <MetricCard label="角色数量" value={`${summary.roles} 个`} helper="当前启用角色" />
      </section>

      <section className="rounded-lg border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-200 px-6 py-4 lg:flex-row lg:items-center">
          <div>
            <div className="flex items-center gap-3">
              <h2 className="text-base font-semibold tracking-normal text-slate-950">
                员工列表
              </h2>
              {isReloading ? (
                <Loader2 className="h-4 w-4 animate-spin text-slate-400" aria-hidden="true" />
              ) : null}
            </div>
            <p className="mt-1 text-sm text-slate-500">
              当前显示 {filteredEmployees.length} 条员工记录。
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
              placeholder="搜索姓名、账号、手机号、岗位、角色"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[1180px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-6 py-3 font-medium">员工姓名</th>
                <th className="px-6 py-3 font-medium">登录账号</th>
                <th className="px-6 py-3 font-medium">手机号</th>
                <th className="px-6 py-3 font-medium">岗位</th>
                <th className="px-6 py-3 font-medium">角色</th>
                <th className="px-6 py-3 font-medium">状态</th>
                <th className="px-6 py-3 font-medium">创建时间</th>
                <th className="px-6 py-3 font-medium">更新时间</th>
                <th className="px-6 py-3 text-right font-medium">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredEmployees.map((employee) => (
                <tr key={employee.employeeId} className="bg-white">
                  <td className="px-6 py-4 font-medium text-slate-950">
                    {employee.employeeName}
                    {employee.loginName === "admin" ? (
                      <span className="ml-2 rounded-md bg-slate-100 px-2 py-1 text-xs text-slate-600">
                        内置管理员
                      </span>
                    ) : null}
                  </td>
                  <td className="px-6 py-4 text-slate-600">{employee.loginName}</td>
                  <td className="px-6 py-4 text-slate-600">{employee.phone || "-"}</td>
                  <td className="px-6 py-4 text-slate-600">{employee.position || "-"}</td>
                  <td className="px-6 py-4 text-slate-600">{employee.roleName || "-"}</td>
                  <td className="px-6 py-4">
                    <StatusBadge status={employee.status} />
                  </td>
                  <td className="px-6 py-4 text-slate-600">
                    {formatDateTime(employee.createdAt)}
                  </td>
                  <td className="px-6 py-4 text-slate-600">
                    {formatDateTime(employee.updatedAt)}
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="gap-2"
                        onClick={() => openEditForm(employee)}
                      >
                        <Edit className="h-4 w-4" aria-hidden="true" />
                        编辑
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="gap-2"
                        onClick={() => {
                          setResetTarget(employee);
                          setResetPassword("");
                        }}
                      >
                        <KeyRound className="h-4 w-4" aria-hidden="true" />
                        重置密码
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="gap-2"
                        disabled={
                          statusChangingId === employee.employeeId ||
                          (employee.loginName === "admin" &&
                            employee.status === "ACTIVE")
                        }
                        onClick={() => toggleEmployeeStatus(employee)}
                      >
                        {statusChangingId === employee.employeeId ? (
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        ) : (
                          <Power className="h-4 w-4" aria-hidden="true" />
                        )}
                        {employee.status === "ACTIVE" ? "禁用" : "启用"}
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
              {filteredEmployees.length === 0 ? (
                <tr>
                  <td className="px-6 py-12 text-center text-slate-500" colSpan={9}>
                    <UserRoundCog
                      className="mx-auto h-10 w-10 text-slate-300"
                      aria-hidden="true"
                    />
                    <p className="mt-3 text-sm">暂无员工记录</p>
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>

      {isFormOpen ? (
        <section className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 px-4 py-6">
          <div className="max-h-[calc(100vh-48px)] w-full max-w-3xl overflow-y-auto rounded-lg bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-lg font-semibold tracking-normal text-slate-950">
                  {isEditing ? "编辑员工" : "新增员工"}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  登录账号创建后可继续编辑；密码只支持新增或重置。
                </p>
              </div>
              <Button type="button" variant="ghost" size="icon" onClick={closeForm}>
                <X className="h-5 w-5" aria-hidden="true" />
              </Button>
            </div>

            <form className="space-y-5 px-6 py-5" onSubmit={form.handleSubmit(onSubmit)}>
              <div className="grid gap-4 md:grid-cols-2">
                <FormField label="员工姓名">
                  <Input {...form.register("employeeName", { required: true })} />
                </FormField>
                <FormField label="登录账号">
                  <Input {...form.register("loginName", { required: true })} />
                </FormField>
                {!isEditing ? (
                  <FormField label="登录密码">
                    <Input
                      type="password"
                      autoComplete="new-password"
                      {...form.register("password")}
                    />
                  </FormField>
                ) : null}
                <FormField label="手机号">
                  <Input {...form.register("phone")} />
                </FormField>
                <FormField label="岗位">
                  <Input {...form.register("position")} placeholder="例如：前台主管" />
                </FormField>
                <FormField label="角色">
                  <select
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    {...form.register("roleId", { required: true })}
                  >
                    {roles.map((role) => (
                      <option key={role.roleId} value={role.roleId}>
                        {role.roleName}
                      </option>
                    ))}
                  </select>
                </FormField>
                <FormField label="状态">
                  <select
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    {...form.register("status")}
                  >
                    {statusOptions.map((status) => (
                      <option key={status.value} value={status.value}>
                        {status.label}
                      </option>
                    ))}
                  </select>
                </FormField>
              </div>

              <FormField label="备注">
                <textarea
                  rows={4}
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

      {resetTarget ? (
        <section className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 px-4 py-6">
          <div className="w-full max-w-md rounded-lg bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-lg font-semibold tracking-normal text-slate-950">
                  重置密码
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {resetTarget.employeeName} / {resetTarget.loginName}
                </p>
              </div>
              <Button type="button" variant="ghost" size="icon" onClick={() => setResetTarget(null)}>
                <X className="h-5 w-5" aria-hidden="true" />
              </Button>
            </div>
            <div className="space-y-5 px-6 py-5">
              <FormField label="新密码">
                <Input
                  type="password"
                  autoComplete="new-password"
                  value={resetPassword}
                  onChange={(event) => setResetPassword(event.target.value)}
                />
              </FormField>
              <div className="flex justify-end gap-3 border-t border-slate-200 pt-5">
                <Button type="button" variant="outline" onClick={() => setResetTarget(null)}>
                  取消
                </Button>
                <Button type="button" onClick={submitResetPassword} disabled={isResettingPassword}>
                  {isResettingPassword ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : null}
                  确认重置
                </Button>
              </div>
            </div>
          </div>
        </section>
      ) : null}
    </div>
  );
}

function MetricCard({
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

function StatusBadge({ status }: { status: EmployeeStatusValue }) {
  const active = status === "ACTIVE";

  return (
    <span
      className={cn(
        "inline-flex rounded-md px-2 py-1 text-xs font-medium ring-1 ring-inset",
        active
          ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
          : "bg-slate-100 text-slate-700 ring-slate-200"
      )}
    >
      {active ? "启用" : "禁用"}
    </span>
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

function formatDateTime(value: string) {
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
