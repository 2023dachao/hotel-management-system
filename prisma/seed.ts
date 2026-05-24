import {
  EmployeeStatus,
  HotelStatus,
  PrismaClient,
  RoleStatus,
  RoomCleanStatus,
  RoomOperationalStatus,
  RoomStatus,
  RoomTypeStatus
} from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();
const defaultHotelId = "00000000-0000-0000-0000-000000000001";

type PermissionSeed = {
  permissionCode: string;
  moduleCode: string;
  actionCode: string;
  description: string;
};

type RoleSeed = {
  roleName: string;
  description: string;
  dataScope: string;
  permissionCodes: string[];
};

function permission(
  moduleCode: string,
  actionCode: string,
  description: string
): PermissionSeed {
  return {
    permissionCode: `${moduleCode}.${actionCode}`,
    moduleCode,
    actionCode,
    description
  };
}

const permissions: PermissionSeed[] = [
  permission("dashboard", "view", "查看工作台"),
  permission("rooms", "view", "查看房间"),
  permission("rooms", "create", "新增房间"),
  permission("rooms", "update", "修改房间"),
  permission("rooms", "clean", "空脏改为空净"),
  permission("rooms", "delete", "删除房间"),
  permission("room-types", "view", "查看房型"),
  permission("room-types", "create", "新增房型"),
  permission("room-types", "update", "修改房型"),
  permission("room-types", "delete", "删除房型"),
  permission("check-ins", "view", "查看入住"),
  permission("check-ins", "create", "办理入住"),
  permission("check-ins", "extend", "办理续住"),
  permission("check-ins", "change-room", "办理换房"),
  permission("check-outs", "view", "查看退房"),
  permission("check-outs", "create", "办理退房"),
  permission("reservations", "view", "查看预订"),
  permission("reservations", "create", "新增预订"),
  permission("reservations", "update", "修改预订"),
  permission("reservations", "cancel", "取消预订"),
  permission("reservations", "check-in", "预订转入住"),
  permission("guests", "view", "查看客户"),
  permission("guests", "create", "新增客户"),
  permission("guests", "update", "修改客户"),
  permission("guests", "delete", "删除客户"),
  permission("employees", "view", "查看员工"),
  permission("employees", "create", "新增员工"),
  permission("employees", "update", "修改员工"),
  permission("employees", "status", "启用禁用员工"),
  permission("employees", "reset-password", "重置员工密码"),
  permission("finance", "view", "查看财务统计"),
  permission("reports", "view", "查看报表中心"),
  permission("reports", "management", "查看经营管理报表"),
  permission("reports", "operation", "查看入住退房预订报表"),
  permission("reports", "finance", "查看财务押金报表"),
  permission("reports", "export", "导出报表"),
  permission("backups", "view", "查看数据备份"),
  permission("backups", "export", "导出酒店备份"),
  permission("backups", "restore-preview", "恢复数据预检"),
  permission("settings", "view", "查看系统设置"),
  permission("settings", "update", "修改系统设置"),
  permission("operation-logs", "view", "查看操作日志"),
  permission("platform-dashboard", "view", "查看平台首页"),
  permission("platform-hotels", "view", "查看酒店"),
  permission("platform-hotels", "create", "新增酒店"),
  permission("platform-hotels", "update", "编辑酒店"),
  permission("platform-hotels", "status", "启用禁用酒店"),
  permission("platform-accounts", "view", "查看酒店账号"),
  permission("platform-accounts", "create", "创建酒店账号"),
  permission("platform-accounts", "update", "编辑酒店账号"),
  permission("platform-plans", "view", "查看套餐"),
  permission("platform-stats", "view", "查看系统使用统计"),
  permission("platform-reports", "view", "查看平台酒店报表概览"),
  permission("platform-backups", "view", "查看平台数据备份"),
  permission("platform-backups", "export", "导出指定酒店备份"),
  permission("platform-backups", "restore-preview", "平台恢复数据预检"),
  permission("platform-logs", "view", "查看平台操作日志"),
  permission("platform-settings", "view", "查看酒店系统设置"),
  permission("permissions", "view", "查看权限")
];

const hotelAdminPermissionCodes = permissions
  .filter((item) => !item.moduleCode.startsWith("platform-"))
  .map((item) => item.permissionCode);

const viewAllBusinessPermissionCodes = [
  "dashboard.view",
  "rooms.view",
  "room-types.view",
  "check-ins.view",
  "check-outs.view",
  "reservations.view",
  "guests.view",
  "finance.view",
  "reports.view",
  "reports.management",
  "reports.operation",
  "reports.finance",
  "reports.export",
  "backups.view",
  "backups.export",
  "backups.restore-preview",
  "settings.view",
  "settings.update",
  "operation-logs.view"
];

const roleSeeds: RoleSeed[] = [
  {
    roleName: "SUPER_ADMIN",
    description: "平台超级管理员，管理所有酒店和平台配置",
    dataScope: "platform",
    permissionCodes: [
      "platform-dashboard.view",
      "platform-hotels.view",
      "platform-hotels.create",
      "platform-hotels.update",
      "platform-hotels.status",
      "platform-accounts.view",
      "platform-accounts.create",
      "platform-accounts.update",
      "platform-plans.view",
      "platform-stats.view",
      "platform-reports.view",
      "platform-backups.view",
      "platform-backups.export",
      "platform-backups.restore-preview",
      "platform-logs.view",
      "platform-settings.view"
    ]
  },
  {
    roleName: "系统管理员",
    description: "拥有系统全部权限",
    dataScope: "all",
    permissionCodes: hotelAdminPermissionCodes
  },
  {
    roleName: "店长",
    description: "查看全部业务数据和经营统计",
    dataScope: "all",
    permissionCodes: viewAllBusinessPermissionCodes
  },
  {
    roleName: "前台",
    description: "操作预订、入住、退房、客户和房间状态",
    dataScope: "front_desk",
    permissionCodes: [
      "dashboard.view",
      "rooms.view",
      "rooms.update",
      "check-ins.view",
      "check-ins.create",
      "check-outs.view",
      "check-outs.create",
      "reservations.view",
      "reservations.create",
      "reservations.update",
      "reservations.cancel",
      "reservations.check-in",
      "guests.view",
      "guests.create",
      "guests.update",
      "reports.view",
      "reports.operation",
      "reports.export"
    ]
  },
  {
    roleName: "收银",
    description: "查看财务统计、退房结算和押金流水",
    dataScope: "cashier",
    permissionCodes: [
      "dashboard.view",
      "check-outs.view",
      "check-outs.create",
      "finance.view",
      "reports.view",
      "reports.finance",
      "reports.export"
    ]
  },
  {
    roleName: "保洁",
    description: "查看房间状态并将空脏改为空净",
    dataScope: "housekeeping",
    permissionCodes: [
      "rooms.view",
      "rooms.clean"
    ]
  }
];

async function main() {
  const adminLoginName = process.env.ADMIN_LOGIN_NAME ?? "admin";
  const adminPassword = process.env.ADMIN_PASSWORD;
  const platformAdminLoginName =
    process.env.PLATFORM_ADMIN_LOGIN_NAME ?? "superadmin";
  const platformAdminPassword =
    process.env.PLATFORM_ADMIN_PASSWORD ?? adminPassword;

  if (!adminPassword) {
    throw new Error("ADMIN_PASSWORD is required for seeding the admin account.");
  }

  if (!platformAdminPassword) {
    throw new Error("PLATFORM_ADMIN_PASSWORD or ADMIN_PASSWORD is required.");
  }

  const passwordHash = await bcrypt.hash(adminPassword, 12);

  const hotel = await prisma.hotel.upsert({
    where: {
      id: defaultHotelId
    },
    update: {},
    create: {
      id: defaultHotelId,
      name: "默认酒店",
      address: null,
      phone: null,
      status: HotelStatus.ACTIVE
    }
  });

  for (const item of permissions) {
    await prisma.permission.upsert({
      where: {
        permissionCode: item.permissionCode
      },
      update: {
        moduleCode: item.moduleCode,
        actionCode: item.actionCode,
        description: item.description
      },
      create: item
    });
  }

  const roles = new Map<string, { roleId: string }>();

  for (const roleSeed of roleSeeds) {
    const role = await prisma.role.upsert({
      where: {
        roleName: roleSeed.roleName
      },
      update: {
        description: roleSeed.description,
        dataScope: roleSeed.dataScope,
        status: RoleStatus.ACTIVE
      },
      create: {
        roleName: roleSeed.roleName,
        description: roleSeed.description,
        dataScope: roleSeed.dataScope,
        status: RoleStatus.ACTIVE
      }
    });

    await prisma.rolePermission.deleteMany({
      where: {
        roleId: role.roleId
      }
    });

    await prisma.rolePermission.createMany({
      data: roleSeed.permissionCodes.map((permissionCode) => ({
        roleId: role.roleId,
        permissionCode
      })),
      skipDuplicates: true
    });

    roles.set(role.roleName, role);
  }

  const adminRole = roles.get("系统管理员");
  const superAdminRole = roles.get("SUPER_ADMIN");

  if (!adminRole) {
    throw new Error("Admin role seed failed.");
  }

  if (!superAdminRole) {
    throw new Error("Platform super admin role seed failed.");
  }

  const platformAdmin = await prisma.employee.upsert({
    where: {
      loginName: platformAdminLoginName
    },
    update: {
      hotelId: null,
      passwordResetRequired: false
    },
    create: {
      hotelId: null,
      employeeName: "平台超级管理员",
      loginName: platformAdminLoginName,
      position: "平台超级管理员",
      passwordHash: await bcrypt.hash(platformAdminPassword, 12),
      status: EmployeeStatus.ACTIVE,
      passwordResetRequired: false
    }
  });

  await prisma.employeeRole.upsert({
    where: {
      employeeId_roleId: {
        employeeId: platformAdmin.employeeId,
        roleId: superAdminRole.roleId
      }
    },
    update: {},
    create: {
      employeeId: platformAdmin.employeeId,
      roleId: superAdminRole.roleId
    }
  });

  const admin = await prisma.employee.upsert({
    where: {
      loginName: adminLoginName
    },
    update: {
      hotelId: hotel.id,
      passwordResetRequired: false
    },
    create: {
      hotelId: hotel.id,
      employeeName: "系统管理员",
      loginName: adminLoginName,
      position: "系统管理员",
      passwordHash,
      status: EmployeeStatus.ACTIVE,
      passwordResetRequired: false
    }
  });

  await prisma.employeeRole.upsert({
    where: {
      employeeId_roleId: {
        employeeId: admin.employeeId,
        roleId: adminRole.roleId
      }
    },
    update: {},
    create: {
      employeeId: admin.employeeId,
      roleId: adminRole.roleId
    }
  });

  const roomType = await prisma.roomType.upsert({
    where: {
      hotelId_roomTypeCode: {
        hotelId: hotel.id,
        roomTypeCode: "DLX-KING"
      }
    },
    update: {},
    create: {
      hotelId: hotel.id,
      roomTypeCode: "DLX-KING",
      roomTypeName: "豪华大床房",
      basePrice: "388.00",
      maxOccupancy: 2,
      bedType: "1 张 1.8m 大床",
      areaSqm: "28.00",
      breakfastPolicy: "double",
      status: RoomTypeStatus.ACTIVE,
      sortOrder: 10,
      createdById: admin.employeeId
    }
  });

  await prisma.room.upsert({
    where: {
      hotelId_roomNo: {
        hotelId: hotel.id,
        roomNo: "301"
      }
    },
    update: {},
    create: {
      hotelId: hotel.id,
      roomNo: "301",
      roomTypeId: roomType.roomTypeId,
      building: "A",
      floor: "3F",
      direction: "南",
      status: RoomStatus.VACANT_CLEAN,
      operationalStatus: RoomOperationalStatus.ACTIVE,
      cleanStatus: RoomCleanStatus.CLEAN,
      sortOrder: 301,
      createdById: admin.employeeId
    }
  });

  console.log("Seed completed.");
  console.log(`Admin loginName: ${adminLoginName}`);
  console.log("Admin password: configured from ADMIN_PASSWORD.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
