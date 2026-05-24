import { Prisma } from "@prisma/client";
import type { CurrentUser } from "@/lib/auth";
import {
  operationModuleLabelMap,
  operationTypeLabelMap,
  type OperationModuleCode,
  type OperationTypeCode
} from "@/lib/operation-log-constants";
import { prisma } from "@/lib/prisma";

type QueryClient = Prisma.TransactionClient | typeof prisma;

export type OperationLogInput = {
  hotelId?: string | null;
  employeeId?: string | null;
  employeeName?: string | null;
  employeeRoles?: string[] | string | null;
  moduleCode: OperationModuleCode;
  moduleName?: string;
  operationType: OperationTypeCode;
  operationObject?: string | null;
  operationContent: string;
  ipAddress?: string | null;
  remark?: string | null;
  createdAt?: Date;
};

export type OperationLogFilters = {
  hotelId?: string;
  platformOnly?: boolean;
  employeeId?: string;
  moduleCode?: OperationModuleCode | "";
  operationType?: OperationTypeCode | "";
  startDate?: string;
  endDate?: string;
};

export type OperationLogEmployeeOption = {
  employeeId: string;
  employeeName: string;
  loginName: string;
};

export async function createOperationLog(
  client: QueryClient,
  input: OperationLogInput
) {
  const snapshot = await resolveEmployeeSnapshot(client, input);

  await client.operationLog.create({
    data: {
      hotelId: input.hotelId ?? null,
      employeeId: input.employeeId ?? null,
      employeeName: truncate(snapshot.employeeName, 50),
      employeeRoles: truncate(snapshot.employeeRoles, 200),
      moduleCode: input.moduleCode,
      moduleName:
        input.moduleName ?? operationModuleLabelMap[input.moduleCode],
      operationType: input.operationType,
      operationObject: truncate(input.operationObject ?? null, 120),
      operationContent: input.operationContent,
      ipAddress: truncate(input.ipAddress ?? null, 100),
      remark: input.remark ?? null,
      createdAt: input.createdAt ?? new Date()
    }
  });
}

export async function logUserOperation(
  client: QueryClient,
  request: Request,
  user: CurrentUser,
  input: Omit<
    OperationLogInput,
    "employeeId" | "employeeName" | "employeeRoles" | "ipAddress"
  >
) {
  await createOperationLog(client, {
    ...input,
    hotelId: user.hotelId,
    employeeId: user.employeeId,
    employeeName: user.employeeName,
    employeeRoles: user.roles.map((role) => role.roleName),
    ipAddress: getClientIp(request)
  });
}

export async function safeCreateOperationLog(
  client: QueryClient,
  input: OperationLogInput
) {
  try {
    await createOperationLog(client, input);
  } catch (error) {
    console.error("Failed to write operation log", error);
  }
}

export async function listOperationLogs(filters: OperationLogFilters = {}) {
  return prisma.operationLog.findMany({
    where: buildOperationLogWhere(filters),
    orderBy: {
      createdAt: "desc"
    },
    include: {
      hotel: true
    },
    take: 300
  });
}

export async function listOperationLogEmployees(
  hotelId?: string | null,
  platformOnly = false
) {
  return prisma.employee.findMany({
    where: platformOnly ? { hotelId: null } : hotelId ? { hotelId } : undefined,
    orderBy: [
      {
        employeeName: "asc"
      },
      {
        loginName: "asc"
      }
    ],
    select: {
      employeeId: true,
      employeeName: true,
      loginName: true
    }
  });
}

export function serializeOperationLog(
  log: Awaited<ReturnType<typeof listOperationLogs>>[number]
) {
  return {
    operationLogId: log.operationLogId,
    hotelId: log.hotelId,
    hotelName: log.hotel?.name ?? null,
    employeeId: log.employeeId,
    employeeName: log.employeeName,
    employeeRoles: log.employeeRoles,
    moduleCode: log.moduleCode,
    moduleName: log.moduleName,
    operationType: log.operationType,
    operationTypeLabel:
      operationTypeLabelMap[log.operationType as OperationTypeCode] ??
      log.operationType,
    operationObject: log.operationObject,
    operationContent: log.operationContent,
    ipAddress: log.ipAddress,
    remark: log.remark,
    createdAt: log.createdAt.toISOString()
  };
}

export function getClientIp(request: Request) {
  const forwardedFor = request.headers.get("x-forwarded-for");

  if (forwardedFor) {
    return forwardedFor.split(",")[0]?.trim() || null;
  }

  return (
    request.headers.get("x-real-ip") ??
    request.headers.get("cf-connecting-ip") ??
    null
  );
}

function buildOperationLogWhere(filters: OperationLogFilters) {
  const where: Prisma.OperationLogWhereInput = {};

  if (filters.platformOnly) {
    where.OR = [
      {
        hotelId: null
      },
      {
        moduleCode: {
          startsWith: "platform-"
        }
      }
    ];
  } else if (filters.hotelId) {
    where.hotelId = filters.hotelId;
  }

  if (filters.employeeId) {
    where.employeeId = filters.employeeId;
  }

  if (filters.moduleCode) {
    where.moduleCode = filters.moduleCode;
  }

  if (filters.operationType) {
    where.operationType = filters.operationType;
  }

  if (filters.startDate || filters.endDate) {
    where.createdAt = {};

    if (filters.startDate) {
      where.createdAt.gte = toStartOfDay(filters.startDate);
    }

    if (filters.endDate) {
      where.createdAt.lt = toNextDay(filters.endDate);
    }
  }

  return where;
}

async function resolveEmployeeSnapshot(
  client: QueryClient,
  input: OperationLogInput
) {
  const explicitRoles = normalizeEmployeeRoles(input.employeeRoles);

  if (input.employeeName || explicitRoles || !input.employeeId) {
    return {
      employeeName: input.employeeName ?? null,
      employeeRoles: explicitRoles
    };
  }

  const employee = await client.employee.findUnique({
    where: {
      employeeId: input.employeeId
    },
    include: {
      employeeRoles: {
        include: {
          role: true
        }
      }
    }
  });

  return {
    employeeName: employee?.employeeName ?? null,
    employeeRoles:
      employee?.employeeRoles
        .map((employeeRole) => employeeRole.role.roleName)
        .join("、") ?? null
  };
}

function normalizeEmployeeRoles(value?: string[] | string | null) {
  if (!value) {
    return null;
  }

  if (Array.isArray(value)) {
    return value.filter(Boolean).join("、") || null;
  }

  return value.trim() || null;
}

function truncate(value: string | null, maxLength: number) {
  if (!value) {
    return null;
  }

  return value.length > maxLength ? value.slice(0, maxLength) : value;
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
