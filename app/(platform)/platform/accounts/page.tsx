import { EmployeeStatus } from "@prisma/client";
import { requirePlatformPagePermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

const dateFormatter = new Intl.DateTimeFormat("zh-CN", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit"
});

export default async function PlatformAccountsPage() {
  await requirePlatformPagePermission("platform-accounts.view");

  const employees = await prisma.employee.findMany({
    where: {
      hotelId: {
        not: null
      }
    },
    orderBy: {
      createdAt: "desc"
    },
    include: {
      hotel: true,
      employeeRoles: {
        include: {
          role: true
        }
      }
    },
    take: 300
  });

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-medium text-slate-500">平台后台</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-normal text-slate-950">
          酒店账号管理
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          查看各酒店员工账号和启用状态。新增酒店默认管理员可在酒店管理中创建。
        </p>
      </div>

      <section className="rounded-lg border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-6 py-4">
          <h2 className="text-base font-semibold tracking-normal text-slate-950">
            酒店员工账号
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            当前展示最近 {employees.length} 个酒店员工账号。
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-6 py-3 font-medium">员工</th>
                <th className="px-6 py-3 font-medium">登录账号</th>
                <th className="px-6 py-3 font-medium">所属酒店</th>
                <th className="px-6 py-3 font-medium">岗位</th>
                <th className="px-6 py-3 font-medium">角色</th>
                <th className="px-6 py-3 font-medium">状态</th>
                <th className="px-6 py-3 font-medium">创建时间</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {employees.map((employee) => (
                <tr key={employee.employeeId} className="bg-white">
                  <td className="px-6 py-4">
                    <div className="font-medium text-slate-950">
                      {employee.employeeName}
                    </div>
                    <div className="mt-1 text-xs text-slate-500">
                      {employee.phone || "-"}
                    </div>
                  </td>
                  <td className="px-6 py-4 text-slate-600">
                    {employee.loginName}
                  </td>
                  <td className="px-6 py-4 text-slate-600">
                    {employee.hotel?.name || "-"}
                  </td>
                  <td className="px-6 py-4 text-slate-600">
                    {employee.position || "-"}
                  </td>
                  <td className="px-6 py-4 text-slate-600">
                    {employee.employeeRoles
                      .map((item) => item.role.roleName)
                      .join("、") || "-"}
                  </td>
                  <td className="px-6 py-4">
                    <span
                      className={cn(
                        "inline-flex rounded-md px-2 py-1 text-xs font-medium ring-1 ring-inset",
                        employee.status === EmployeeStatus.ACTIVE
                          ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                          : "bg-slate-100 text-slate-600 ring-slate-200"
                      )}
                    >
                      {employee.status === EmployeeStatus.ACTIVE ? "启用" : "禁用"}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-slate-600">
                    {dateFormatter.format(employee.createdAt)}
                  </td>
                </tr>
              ))}
              {employees.length === 0 ? (
                <tr>
                  <td className="px-6 py-12 text-center text-slate-500" colSpan={7}>
                    暂无酒店员工账号
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
