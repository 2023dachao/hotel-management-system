export type DashboardMenuPermission = {
  href: string;
  permission: string;
};

export const dashboardMenuPermissions: DashboardMenuPermission[] = [
  {
    href: "/dashboard",
    permission: "dashboard.view"
  },
  {
    href: "/rooms",
    permission: "rooms.view"
  },
  {
    href: "/room-types",
    permission: "room-types.view"
  },
  {
    href: "/check-ins",
    permission: "check-ins.view"
  },
  {
    href: "/check-outs",
    permission: "check-outs.view"
  },
  {
    href: "/reservations",
    permission: "reservations.view"
  },
  {
    href: "/guests",
    permission: "guests.view"
  },
  {
    href: "/employees",
    permission: "employees.view"
  },
  {
    href: "/finance",
    permission: "finance.view"
  },
  {
    href: "/reports",
    permission: "reports.view"
  },
  {
    href: "/backups",
    permission: "backups.view"
  },
  {
    href: "/settings",
    permission: "settings.view"
  },
  {
    href: "/operation-logs",
    permission: "operation-logs.view"
  },
  {
    href: "/permissions",
    permission: "permissions.view"
  }
];

export const platformMenuPermissions: DashboardMenuPermission[] = [
  {
    href: "/platform",
    permission: "platform-dashboard.view"
  },
  {
    href: "/platform/hotels",
    permission: "platform-hotels.view"
  },
  {
    href: "/platform/accounts",
    permission: "platform-accounts.view"
  },
  {
    href: "/platform/plans",
    permission: "platform-plans.view"
  },
  {
    href: "/platform/stats",
    permission: "platform-stats.view"
  },
  {
    href: "/platform/reports",
    permission: "platform-reports.view"
  },
  {
    href: "/platform/backups",
    permission: "platform-backups.view"
  },
  {
    href: "/platform/logs",
    permission: "platform-logs.view"
  },
  {
    href: "/platform/settings",
    permission: "platform-settings.view"
  }
];

export function getDefaultPathForPermissions(permissions: string[]) {
  const permissionSet = new Set(permissions);
  const platformItem = platformMenuPermissions.find((item) =>
    permissionSet.has(item.permission)
  );

  if (platformItem) {
    return platformItem.href;
  }

  const defaultItem = dashboardMenuPermissions.find((item) =>
    permissionSet.has(item.permission)
  );

  return defaultItem?.href ?? "/login";
}
