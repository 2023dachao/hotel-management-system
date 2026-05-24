import { Check, Clock3, Info, ShieldCheck, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { requirePagePermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

type CapabilityKey =
  | "view"
  | "create"
  | "update"
  | "delete"
  | "export"
  | "finance"
  | "employees"
  | "settings"
  | "backups"
  | "logs";

type MatrixAction = "view" | "create" | "update" | "delete" | "export";

type RoleDefinition = {
  roleName: string;
  label: string;
  scope: string;
  summary: string;
};

type CapabilityDefinition = {
  key: CapabilityKey;
  label: string;
  description: string;
  codes: string[];
};

type ModuleDefinition = {
  name: string;
  description: string;
  actions: Record<MatrixAction, string[]>;
};

const roleDefinitions: RoleDefinition[] = [
  {
    roleName: "系统管理员",
    label: "系统管理员",
    scope: "酒店后台",
    summary: "负责本酒店全部业务、员工、系统设置、备份和审计。"
  },
  {
    roleName: "店长",
    label: "店长",
    scope: "酒店后台",
    summary: "查看经营数据、报表、备份和操作日志，不负责员工账号维护。"
  },
  {
    roleName: "前台",
    label: "前台",
    scope: "酒店后台",
    summary: "处理预订、入住、退房、客户资料和房间状态。"
  },
  {
    roleName: "收银",
    label: "收银",
    scope: "酒店后台",
    summary: "处理退房结算，查看财务、押金和财务类报表。"
  },
  {
    roleName: "保洁",
    label: "保洁",
    scope: "酒店后台",
    summary: "查看房间状态，并将空脏房间更新为空净。"
  },
  {
    roleName: "SUPER_ADMIN",
    label: "平台超级管理员",
    scope: "平台后台",
    summary: "系统运营方角色，用于管理酒店、平台账号、平台统计和平台审计。"
  }
];

const capabilities: CapabilityDefinition[] = [
  {
    key: "view",
    label: "查看",
    description: "是否能进入对应后台并查看已授权的数据。",
    codes: [
      "dashboard.view",
      "rooms.view",
      "room-types.view",
      "check-ins.view",
      "check-outs.view",
      "reservations.view",
      "guests.view",
      "finance.view",
      "reports.view",
      "backups.view",
      "operation-logs.view",
      "employees.view",
      "settings.view",
      "platform-dashboard.view",
      "platform-hotels.view",
      "platform-accounts.view",
      "platform-plans.view",
      "platform-stats.view",
      "platform-reports.view",
      "platform-backups.view",
      "platform-logs.view",
      "platform-settings.view"
    ]
  },
  {
    key: "create",
    label: "新增",
    description: "是否能新增业务数据或平台数据。",
    codes: [
      "rooms.create",
      "room-types.create",
      "check-ins.create",
      "check-outs.create",
      "reservations.create",
      "guests.create",
      "employees.create",
      "platform-hotels.create",
      "platform-accounts.create"
    ]
  },
  {
    key: "update",
    label: "编辑",
    description: "是否能修改业务数据、变更状态或执行预检类操作。",
    codes: [
      "rooms.update",
      "rooms.clean",
      "room-types.update",
      "check-ins.extend",
      "check-ins.change-room",
      "reservations.update",
      "reservations.check-in",
      "guests.update",
      "employees.update",
      "employees.status",
      "employees.reset-password",
      "settings.update",
      "backups.restore-preview",
      "platform-hotels.update",
      "platform-hotels.status",
      "platform-accounts.update",
      "platform-backups.restore-preview"
    ]
  },
  {
    key: "delete",
    label: "删除",
    description: "是否能删除数据或执行取消预订这类破坏性操作。",
    codes: [
      "rooms.delete",
      "room-types.delete",
      "guests.delete",
      "reservations.cancel"
    ]
  },
  {
    key: "export",
    label: "导出",
    description: "是否能导出报表或备份文件。",
    codes: ["reports.export", "backups.export", "platform-backups.export"]
  },
  {
    key: "finance",
    label: "财务访问",
    description: "是否能查看财务统计、押金流水和财务类报表。",
    codes: ["finance.view", "reports.finance", "platform-stats.view", "platform-reports.view"]
  },
  {
    key: "employees",
    label: "员工管理",
    description: "是否能维护员工账号、启用禁用、重置密码或管理平台酒店账号。",
    codes: [
      "employees.view",
      "employees.create",
      "employees.update",
      "employees.status",
      "employees.reset-password",
      "platform-accounts.view",
      "platform-accounts.create",
      "platform-accounts.update"
    ]
  },
  {
    key: "settings",
    label: "系统设置",
    description: "是否能查看或修改酒店系统设置，或查看平台侧酒店设置。",
    codes: ["settings.view", "settings.update", "platform-settings.view"]
  },
  {
    key: "backups",
    label: "数据备份",
    description: "是否能导出备份文件或执行恢复预检。",
    codes: [
      "backups.view",
      "backups.export",
      "backups.restore-preview",
      "platform-backups.view",
      "platform-backups.export",
      "platform-backups.restore-preview"
    ]
  },
  {
    key: "logs",
    label: "操作日志",
    description: "是否能查看酒店或平台操作日志。",
    codes: ["operation-logs.view", "platform-logs.view"]
  }
];

const actionLabels: Record<MatrixAction, string> = {
  view: "查看",
  create: "新增",
  update: "编辑",
  delete: "删除",
  export: "导出"
};

const moduleDetails: ModuleDefinition[] = [
  {
    name: "仪表盘",
    description: "后台首页和经营核心指标",
    actions: { view: ["dashboard.view"], create: [], update: [], delete: [], export: [] }
  },
  {
    name: "房型管理",
    description: "房型、价格、床型、启用状态",
    actions: {
      view: ["room-types.view"],
      create: ["room-types.create"],
      update: ["room-types.update"],
      delete: ["room-types.delete"],
      export: []
    }
  },
  {
    name: "房间管理",
    description: "房间列表、房态、清洁状态",
    actions: {
      view: ["rooms.view"],
      create: ["rooms.create"],
      update: ["rooms.update", "rooms.clean"],
      delete: ["rooms.delete"],
      export: []
    }
  },
  {
    name: "入住管理",
    description: "办理入住、续住、换房",
    actions: {
      view: ["check-ins.view"],
      create: ["check-ins.create"],
      update: ["check-ins.extend", "check-ins.change-room"],
      delete: [],
      export: []
    }
  },
  {
    name: "退房管理",
    description: "退房结算、押金退还和补收",
    actions: {
      view: ["check-outs.view"],
      create: ["check-outs.create"],
      update: [],
      delete: [],
      export: []
    }
  },
  {
    name: "预订管理",
    description: "新增、编辑、取消预订和预订转入住",
    actions: {
      view: ["reservations.view"],
      create: ["reservations.create"],
      update: ["reservations.update", "reservations.check-in"],
      delete: ["reservations.cancel"],
      export: []
    }
  },
  {
    name: "客户管理",
    description: "客户资料、历史入住和消费记录",
    actions: {
      view: ["guests.view"],
      create: ["guests.create"],
      update: ["guests.update"],
      delete: ["guests.delete"],
      export: []
    }
  },
  {
    name: "财务统计",
    description: "收入、押金、流水和结算统计",
    actions: { view: ["finance.view"], create: [], update: [], delete: [], export: [] }
  },
  {
    name: "报表导出",
    description: "经营报表、财务报表和 Excel 导出",
    actions: {
      view: ["reports.view", "reports.management", "reports.operation", "reports.finance"],
      create: [],
      update: [],
      delete: [],
      export: ["reports.export"]
    }
  },
  {
    name: "数据备份",
    description: "酒店数据备份导出和恢复预检",
    actions: {
      view: ["backups.view"],
      create: [],
      update: ["backups.restore-preview"],
      delete: [],
      export: ["backups.export"]
    }
  },
  {
    name: "操作日志",
    description: "关键操作审计记录",
    actions: {
      view: ["operation-logs.view"],
      create: [],
      update: [],
      delete: [],
      export: []
    }
  },
  {
    name: "员工管理",
    description: "员工账号、启用禁用、重置密码",
    actions: {
      view: ["employees.view"],
      create: ["employees.create"],
      update: ["employees.update", "employees.status", "employees.reset-password"],
      delete: [],
      export: []
    }
  },
  {
    name: "系统设置",
    description: "酒店基础设置、押金、营业配置",
    actions: {
      view: ["settings.view"],
      create: [],
      update: ["settings.update"],
      delete: [],
      export: []
    }
  }
];

export default async function PermissionsPage() {
  await requirePagePermission("permissions.view");

  const roles = await prisma.role.findMany({
    where: {
      roleName: {
        in: roleDefinitions.map((role) => role.roleName)
      }
    },
    include: {
      rolePermissions: {
        include: {
          permission: true
        }
      }
    }
  });

  const roleMap = new Map(roles.map((role) => [role.roleName, role]));
  const permissionMap = new Map(
    roles.flatMap((role) =>
      role.rolePermissions.map((rolePermission) => [
        rolePermission.permissionCode,
        rolePermission.permission.description ?? rolePermission.permissionCode
      ])
    )
  );
  const rolePermissionSets = new Map(
    roles.map((role) => [
      role.roleName,
      new Set(
        role.rolePermissions.map(
          (rolePermission) => rolePermission.permissionCode
        )
      )
    ])
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <p className="text-sm font-medium text-primary">权限管理</p>
          <h1 className="mt-2 text-2xl font-semibold tracking-normal text-slate-950">
            角色权限说明
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            当前版本采用系统预设角色权限，暂不支持自定义编辑。员工管理负责员工账号和角色分配，本页负责说明每个角色能做什么。
          </p>
        </div>
        <Button type="button" variant="outline" disabled className="gap-2">
          <Clock3 className="h-4 w-4" aria-hidden="true" />
          自定义权限配置 即将支持
        </Button>
      </div>

      <section className="rounded-lg border border-sky-200 bg-sky-50 px-5 py-4 text-sm text-sky-800">
        <div className="flex gap-3">
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p>
            本页不会修改任何角色权限，也不会影响员工管理中的角色分配。后续版本可开放自定义角色、权限勾选、审批和审计能力。
          </p>
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {roleDefinitions.map((definition) => {
          const role = roleMap.get(definition.roleName);
          return (
            <div
              key={definition.roleName}
              className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-slate-500">
                    {definition.scope}
                  </p>
                  <h2 className="mt-2 text-lg font-semibold tracking-normal text-slate-950">
                    {definition.label}
                  </h2>
                </div>
                <ShieldCheck className="h-5 w-5 text-primary" aria-hidden="true" />
              </div>
              <p className="mt-3 text-sm text-slate-600">{definition.summary}</p>
              <p className="mt-3 text-xs text-slate-500">
                {role?.description ?? "该预设角色尚未初始化到数据库"}
              </p>
            </div>
          );
        })}
      </section>

      <section className="rounded-lg border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-6 py-4">
          <h2 className="text-base font-semibold tracking-normal text-slate-950">
            核心权限维度
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            用酒店管理者更容易理解的维度展示权限范围。鼠标悬停可查看对应权限码。
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1320px] table-fixed text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="w-[240px] px-6 py-3 font-medium">权限维度</th>
                {roleDefinitions.map((role) => (
                  <th key={role.roleName} className="w-[180px] px-6 py-3 font-medium">
                    {role.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {capabilities.map((capability) => (
                <tr key={capability.key} className="bg-white align-top">
                  <td className="px-6 py-4">
                    <p className="font-medium text-slate-950">{capability.label}</p>
                    <p className="mt-1 text-xs text-slate-500">
                      {capability.description}
                    </p>
                  </td>
                  {roleDefinitions.map((role) => (
                    <td key={`${capability.key}-${role.roleName}`} className="px-6 py-4">
                      <CapabilityBadge
                        granted={hasAnyPermission(
                          rolePermissionSets.get(role.roleName),
                          capability.codes
                        )}
                        codes={capability.codes}
                        permissionMap={permissionMap}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-lg border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-6 py-4">
          <h2 className="text-base font-semibold tracking-normal text-slate-950">
            酒店后台模块动作明细
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            该明细面向酒店后台模块，平台超级管理员主要使用平台后台，不直接混用普通酒店业务操作。
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1280px] table-fixed text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="w-[240px] px-6 py-3 font-medium">业务模块</th>
                {roleDefinitions.map((role) => (
                  <th key={role.roleName} className="w-[210px] px-6 py-3 font-medium">
                    {role.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {moduleDetails.map((module) => (
                <tr key={module.name} className="bg-white align-top">
                  <td className="px-6 py-4">
                    <p className="font-medium text-slate-950">{module.name}</p>
                    <p className="mt-1 text-xs text-slate-500">
                      {module.description}
                    </p>
                  </td>
                  {roleDefinitions.map((role) => (
                    <td key={`${module.name}-${role.roleName}`} className="px-6 py-4">
                      <div className="grid grid-cols-5 gap-1.5">
                        {(Object.keys(actionLabels) as MatrixAction[]).map((action) => (
                          <ActionBadge
                            key={action}
                            label={actionLabels[action]}
                            granted={hasAnyPermission(
                              rolePermissionSets.get(role.roleName),
                              module.actions[action]
                            )}
                            codes={module.actions[action]}
                            permissionMap={permissionMap}
                          />
                        ))}
                      </div>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-lg border border-slate-200 bg-white p-5 text-sm text-slate-600 shadow-sm">
        <h2 className="text-base font-semibold tracking-normal text-slate-950">
          说明
        </h2>
        <p className="mt-2">
          “编辑”包含修改、启用/禁用、清洁、续住、换房、重置密码、预订转入住和恢复预检等操作；“删除”包含删除数据和取消预订等破坏性操作。平台超级管理员使用平台后台管理酒店和平台账号，不默认进入某一家酒店办理业务。
        </p>
      </section>
    </div>
  );
}

function CapabilityBadge({
  granted,
  codes,
  permissionMap
}: {
  granted: boolean;
  codes: string[];
  permissionMap: Map<string, string>;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-8 items-center gap-2 rounded-md px-3 text-xs font-medium ring-1 ring-inset",
        granted
          ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
          : "bg-slate-50 text-slate-400 ring-slate-200"
      )}
      title={formatPermissionTitle(codes, permissionMap)}
    >
      {granted ? (
        <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      ) : (
        <X className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      )}
      {granted ? "允许" : "无权限"}
    </span>
  );
}

function ActionBadge({
  label,
  granted,
  codes,
  permissionMap
}: {
  label: string;
  granted: boolean;
  codes: string[];
  permissionMap: Map<string, string>;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-8 min-w-0 items-center justify-center gap-1 rounded-md px-1.5 text-[11px] font-medium ring-1 ring-inset",
        granted
          ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
          : "bg-slate-50 text-slate-400 ring-slate-200"
      )}
      title={formatPermissionTitle(codes, permissionMap)}
    >
      {granted ? (
        <Check className="h-3 w-3 shrink-0" aria-hidden="true" />
      ) : (
        <X className="h-3 w-3 shrink-0" aria-hidden="true" />
      )}
      <span className="truncate">{label}</span>
    </span>
  );
}

function formatPermissionTitle(codes: string[], permissionMap: Map<string, string>) {
  if (codes.length === 0) {
    return "该维度无对应权限码";
  }

  return codes
    .map((code) => `${code}: ${permissionMap.get(code) ?? "未初始化"}`)
    .join("\n");
}

function hasAnyPermission(permissionSet: Set<string> | undefined, codes: string[]) {
  if (!permissionSet || codes.length === 0) {
    return false;
  }

  return codes.some((code) => permissionSet.has(code));
}
