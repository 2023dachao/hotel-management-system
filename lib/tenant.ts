import type { CurrentUser } from "@/lib/auth";

export type TenantContext = {
  hotelId: string;
  hotelName: string;
  employeeId: string;
  role: string | null;
};

export function getTenantContext(user: CurrentUser): TenantContext {
  if (!user.hotelId || !user.hotelName) {
    throw new Error("Current user is not bound to a hotel tenant.");
  }

  return {
    hotelId: user.hotelId,
    hotelName: user.hotelName,
    employeeId: user.employeeId,
    role: user.role
  };
}

export function withHotelScope<TWhere extends object>(
  user: CurrentUser,
  where?: TWhere
): TWhere & { hotelId: string } {
  if (!user.hotelId) {
    throw new Error("Current user is not bound to a hotel tenant.");
  }

  return {
    ...(where ?? ({} as TWhere)),
    hotelId: user.hotelId
  };
}
