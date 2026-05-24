import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { BackupExportQuery } from "@/lib/validations/backup";

export const BACKUP_FORMAT = "hotel-management-system.backup";
export const BACKUP_VERSION = 1;

export type NormalizedBackupFilters = {
  startDate?: string;
  endDate?: string;
};

type CountMap = Record<string, number>;

const depositBusinessTypes = [
  "CHECK_IN_DEPOSIT",
  "DEPOSIT_COLLECTED",
  "DEPOSIT_REFUNDED",
  "DEPOSIT_DEDUCTION"
] as const;

export function normalizeBackupFilters(
  filters: BackupExportQuery
): NormalizedBackupFilters {
  const startDate = normalizeDate(filters.startDate);
  const endDate = normalizeDate(filters.endDate);

  if (startDate && endDate && endDate < startDate) {
    return {
      startDate,
      endDate: startDate
    };
  }

  return {
    startDate,
    endDate
  };
}

export async function getBackupOverview(hotelId: string) {
  const [
    hotel,
    roomTypeCount,
    roomCount,
    employeeCount,
    guestCount,
    reservationCount,
    checkInCount,
    checkOutCount,
    financeCount,
    depositCount,
    operationLogCount,
    lastBackupLog
  ] = await Promise.all([
    prisma.hotel.findUnique({
      where: {
        id: hotelId
      },
      select: {
        id: true,
        name: true,
        status: true
      }
    }),
    prisma.roomType.count({ where: { hotelId } }),
    prisma.room.count({ where: { hotelId } }),
    prisma.employee.count({ where: { hotelId } }),
    prisma.guest.count({ where: { hotelId } }),
    prisma.reservation.count({ where: { hotelId } }),
    prisma.checkIn.count({ where: { hotelId } }),
    prisma.checkOut.count({ where: { hotelId } }),
    prisma.financeTransaction.count({ where: { hotelId } }),
    prisma.financeTransaction.count({
      where: {
        hotelId,
        businessType: {
          in: [...depositBusinessTypes]
        }
      }
    }),
    prisma.operationLog.count({ where: { hotelId } }),
    prisma.operationLog.findFirst({
      where: {
        hotelId,
        moduleCode: "backups",
        operationType: "BACKUP_EXPORT"
      },
      orderBy: {
        createdAt: "desc"
      }
    })
  ]);

  return {
    hotel,
    counts: {
      roomTypes: roomTypeCount,
      rooms: roomCount,
      employees: employeeCount,
      guests: guestCount,
      reservations: reservationCount,
      checkIns: checkInCount,
      checkOuts: checkOutCount,
      financeTransactions: financeCount,
      depositTransactions: depositCount,
      operationLogs: operationLogCount
    },
    lastBackupAt: lastBackupLog?.createdAt.toISOString() ?? null
  };
}

export async function getPlatformBackupOverview() {
  const hotels = await prisma.hotel.findMany({
    orderBy: {
      createdAt: "desc"
    },
    include: {
      _count: {
        select: {
          employees: true,
          roomTypes: true,
          rooms: true,
          guests: true,
          reservations: true,
          checkIns: true,
          checkOuts: true,
          financeTransactions: true,
          operationLogs: true
        }
      }
    }
  });

  const lastLogs = await prisma.operationLog.findMany({
    where: {
      moduleCode: {
        in: ["backups", "platform-backups"]
      },
      operationType: "BACKUP_EXPORT",
      hotelId: {
        not: null
      }
    },
    orderBy: {
      createdAt: "desc"
    },
    distinct: ["hotelId"]
  });
  const lastBackupMap = new Map(
    lastLogs.map((log) => [log.hotelId, log.createdAt.toISOString()])
  );

  return hotels.map((hotel) => ({
    hotelId: hotel.id,
    hotelName: hotel.name,
    status: hotel.status,
    counts: {
      employees: hotel._count.employees,
      roomTypes: hotel._count.roomTypes,
      rooms: hotel._count.rooms,
      guests: hotel._count.guests,
      reservations: hotel._count.reservations,
      checkIns: hotel._count.checkIns,
      checkOuts: hotel._count.checkOuts,
      financeTransactions: hotel._count.financeTransactions,
      operationLogs: hotel._count.operationLogs
    },
    lastBackupAt: lastBackupMap.get(hotel.id) ?? null
  }));
}

export async function getBackupPackage(
  hotelId: string,
  filters: NormalizedBackupFilters = {}
) {
  const hotel = await prisma.hotel.findUnique({
    where: {
      id: hotelId
    },
    include: {
      setting: true
    }
  });

  if (!hotel) {
    throw new Error("HOTEL_NOT_FOUND");
  }

  const [
    roomTypes,
    rooms,
    employees,
    guests,
    reservations,
    checkIns,
    checkOuts,
    financeTransactions,
    depositTransactions,
    operationLogs
  ] = await Promise.all([
    prisma.roomType.findMany({
      where: {
        hotelId
      },
      orderBy: [{ sortOrder: "asc" }, { roomTypeName: "asc" }]
    }),
    prisma.room.findMany({
      where: {
        hotelId
      },
      orderBy: [{ sortOrder: "asc" }, { roomNo: "asc" }]
    }),
    prisma.employee.findMany({
      where: {
        hotelId
      },
      orderBy: [{ employeeName: "asc" }, { loginName: "asc" }],
      select: {
        employeeId: true,
        hotelId: true,
        employeeName: true,
        loginName: true,
        phone: true,
        position: true,
        status: true,
        passwordResetRequired: true,
        failedLoginCount: true,
        lockedUntil: true,
        lastLoginAt: true,
        remark: true,
        createdAt: true,
        updatedAt: true,
        employeeRoles: {
          select: {
            role: {
              select: {
                roleId: true,
                roleName: true,
                description: true,
                dataScope: true,
                status: true
              }
            }
          }
        }
      }
    }),
    prisma.guest.findMany({
      where: {
        hotelId
      },
      orderBy: [{ guestName: "asc" }, { createdAt: "desc" }]
    }),
    prisma.reservation.findMany({
      where: {
        hotelId,
        ...dateWhere("createdAt", filters)
      },
      orderBy: {
        createdAt: "desc"
      }
    }),
    prisma.checkIn.findMany({
      where: {
        hotelId,
        ...dateWhere("checkInAt", filters)
      },
      orderBy: {
        checkInAt: "desc"
      }
    }),
    prisma.checkOut.findMany({
      where: {
        hotelId,
        ...dateWhere("actualCheckOutAt", filters)
      },
      orderBy: {
        actualCheckOutAt: "desc"
      }
    }),
    prisma.financeTransaction.findMany({
      where: {
        hotelId,
        ...dateWhere("createdAt", filters)
      },
      orderBy: {
        createdAt: "desc"
      }
    }),
    prisma.financeTransaction.findMany({
      where: {
        hotelId,
        businessType: {
          in: [...depositBusinessTypes]
        },
        ...dateWhere("createdAt", filters)
      },
      orderBy: {
        createdAt: "desc"
      }
    }),
    prisma.operationLog.findMany({
      where: {
        hotelId,
        ...dateWhere("createdAt", filters)
      },
      orderBy: {
        createdAt: "desc"
      },
      take: 5000
    })
  ]);

  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    scope: "hotel",
    filters,
    hotel: sanitize(hotel),
    sections: {
      hotelSetting: sanitize(hotel.setting),
      roomTypes: sanitize(roomTypes),
      rooms: sanitize(rooms),
      employees: sanitize(employees),
      guests: sanitize(guests),
      reservations: sanitize(reservations),
      checkIns: sanitize(checkIns),
      checkOuts: sanitize(checkOuts),
      financeTransactions: sanitize(financeTransactions),
      depositTransactions: sanitize(depositTransactions),
      operationLogs: sanitize(operationLogs)
    },
    summary: {
      hotelSetting: hotel.setting ? 1 : 0,
      roomTypes: roomTypes.length,
      rooms: rooms.length,
      employees: employees.length,
      guests: guests.length,
      reservations: reservations.length,
      checkIns: checkIns.length,
      checkOuts: checkOuts.length,
      financeTransactions: financeTransactions.length,
      depositTransactions: depositTransactions.length,
      operationLogs: operationLogs.length
    } satisfies CountMap
  };
}

export function buildBackupFilename(hotelName: string, filters: NormalizedBackupFilters) {
  const safeHotelName = hotelName.replace(/[\\/:*?"<>|]/g, "").slice(0, 40);
  const range = filters.startDate || filters.endDate
    ? `${filters.startDate ?? "all"}_${filters.endDate ?? "all"}`
    : "all";

  return `${safeHotelName || "hotel"}_backup_${range}_${toDateStamp(new Date())}.json`;
}

export function validateBackupForHotel(
  backup: unknown,
  targetHotelId: string
) {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!isRecord(backup)) {
    return {
      ok: false,
      errors: ["备份文件必须是 JSON 对象"],
      warnings,
      summary: {}
    };
  }

  if (backup.format !== BACKUP_FORMAT) {
    errors.push("备份文件格式不正确");
  }

  if (backup.version !== BACKUP_VERSION) {
    warnings.push("备份文件版本与当前系统版本不同，请谨慎恢复");
  }

  const hotel = isRecord(backup.hotel) ? backup.hotel : null;

  if (!hotel?.id) {
    errors.push("备份文件缺少酒店 ID");
  } else if (hotel.id !== targetHotelId) {
    errors.push("备份文件 hotelId 与当前目标酒店不一致，禁止恢复");
  }

  const sections = isRecord(backup.sections) ? backup.sections : {};
  const summary: CountMap = {};

  for (const [sectionName, value] of Object.entries(sections)) {
    if (Array.isArray(value)) {
      summary[sectionName] = value.length;
      collectHotelIdErrors(sectionName, value, targetHotelId, errors);
    } else if (value && isRecord(value)) {
      summary[sectionName] = 1;
      collectHotelIdErrors(sectionName, [value], targetHotelId, errors);
    } else {
      summary[sectionName] = 0;
    }
  }

  if (!("sections" in backup)) {
    errors.push("备份文件缺少 sections 数据");
  }

  warnings.push("当前恢复功能仅做预检，不会写入或覆盖正式数据");

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    summary
  };
}

function collectHotelIdErrors(
  sectionName: string,
  rows: unknown[],
  targetHotelId: string,
  errors: string[]
) {
  for (const [index, row] of rows.entries()) {
    if (!isRecord(row) || !("hotelId" in row)) {
      continue;
    }

    if (row.hotelId !== targetHotelId) {
      errors.push(`${sectionName} 第 ${index + 1} 条数据 hotelId 不匹配`);
      return;
    }
  }
}

function dateWhere(field: string, filters: NormalizedBackupFilters) {
  if (!filters.startDate && !filters.endDate) {
    return {};
  }

  const range: Prisma.DateTimeFilter = {};

  if (filters.startDate) {
    range.gte = toStartOfDay(filters.startDate);
  }

  if (filters.endDate) {
    range.lt = toNextDay(filters.endDate);
  }

  return {
    [field]: range
  };
}

function sanitize<T>(value: T): T {
  return JSON.parse(
    JSON.stringify(value, (_key, rawValue) => {
      if (typeof rawValue === "bigint") {
        return rawValue.toString();
      }

      return rawValue;
    })
  ) as T;
}

function normalizeDate(value?: string) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return undefined;
  }

  return value;
}

function toStartOfDay(value: string) {
  const date = new Date(`${value}T00:00:00`);
  date.setHours(0, 0, 0, 0);
  return date;
}

function toNextDay(value: string) {
  const date = toStartOfDay(value);
  date.setDate(date.getDate() + 1);
  return date;
}

function toDateStamp(value: Date) {
  const pad = (part: number) => part.toString().padStart(2, "0");

  return [
    value.getFullYear(),
    pad(value.getMonth() + 1),
    pad(value.getDate()),
    pad(value.getHours()),
    pad(value.getMinutes()),
    pad(value.getSeconds())
  ].join("");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
