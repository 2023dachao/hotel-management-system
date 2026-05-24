import { Prisma } from "@prisma/client";
import { toNumber } from "@/lib/room-type-api";

export type HotelSettingsWithHotel = Prisma.HotelGetPayload<{
  include: {
    setting: true;
  };
}>;

export type SerializedHotelSettings = ReturnType<typeof serializeHotelSettings>;

export const defaultHotelSettingValues = {
  logoUrl: null,
  defaultCheckInTime: "14:00",
  defaultCheckOutTime: "12:00",
  defaultDepositAmount: 0,
  enableDeposit: true,
  enableReservation: true,
  enableFinance: true,
  receiptTitle: null,
  receiptFooter: null,
  remark: null
};

export function serializeHotelSettings(hotel: HotelSettingsWithHotel) {
  const setting = hotel.setting;

  return {
    hotelId: hotel.id,
    hotelName: hotel.name,
    logoUrl: setting?.logoUrl ?? defaultHotelSettingValues.logoUrl,
    address: hotel.address,
    frontDeskPhone: hotel.phone,
    contactName: hotel.contactName,
    defaultCheckInTime:
      setting?.defaultCheckInTime ??
      defaultHotelSettingValues.defaultCheckInTime,
    defaultCheckOutTime:
      setting?.defaultCheckOutTime ??
      defaultHotelSettingValues.defaultCheckOutTime,
    defaultDepositAmount:
      toNumber(setting?.defaultDepositAmount) ??
      defaultHotelSettingValues.defaultDepositAmount,
    enableDeposit:
      setting?.enableDeposit ?? defaultHotelSettingValues.enableDeposit,
    enableReservation:
      setting?.enableReservation ?? defaultHotelSettingValues.enableReservation,
    enableFinance:
      setting?.enableFinance ?? defaultHotelSettingValues.enableFinance,
    receiptTitle: setting?.receiptTitle ?? hotel.name,
    receiptFooter: setting?.receiptFooter ?? null,
    remark: setting?.remark ?? null,
    updatedAt: (setting?.updatedAt ?? hotel.updatedAt).toISOString()
  };
}

export function normalizeOptionalString(value?: string | null) {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

export function buildSettingMutationData(input: {
  logoUrl?: string | null;
  defaultCheckInTime: string;
  defaultCheckOutTime: string;
  defaultDepositAmount: number;
  enableDeposit: boolean;
  enableReservation: boolean;
  enableFinance: boolean;
  receiptTitle?: string | null;
  receiptFooter?: string | null;
  remark?: string | null;
}) {
  return {
    logoUrl: normalizeOptionalString(input.logoUrl),
    defaultCheckInTime: input.defaultCheckInTime,
    defaultCheckOutTime: input.defaultCheckOutTime,
    defaultDepositAmount: new Prisma.Decimal(input.defaultDepositAmount),
    enableDeposit: input.enableDeposit,
    enableReservation: input.enableReservation,
    enableFinance: input.enableFinance,
    receiptTitle: normalizeOptionalString(input.receiptTitle),
    receiptFooter: normalizeOptionalString(input.receiptFooter),
    remark: normalizeOptionalString(input.remark)
  };
}
