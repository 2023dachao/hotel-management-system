import { RoleStatus } from "@prisma/client";
import { EmployeesClient } from "@/components/employees/employees-client";
import {
  serializeEmployee,
  serializeRoleOption
} from "@/lib/employee-api";
import { requirePagePermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function EmployeesPage() {
  const user = await requirePagePermission("employees.view");

  const [employees, roles] = await Promise.all([
    prisma.employee.findMany({
      where: {
        hotelId: user.hotelId!
      },
      orderBy: {
        createdAt: "desc"
      },
      include: {
        employeeRoles: {
          include: {
            role: true
          }
        }
      }
    }),
    prisma.role.findMany({
      where: {
        status: RoleStatus.ACTIVE
      },
      orderBy: {
        roleName: "asc"
      },
      select: {
        roleId: true,
        roleName: true,
        description: true
      }
    })
  ]);

  return (
    <EmployeesClient
      initialEmployees={employees.map(serializeEmployee)}
      roles={roles.map(serializeRoleOption)}
    />
  );
}
