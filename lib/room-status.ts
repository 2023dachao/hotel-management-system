import {
  RoomCleanStatus,
  RoomOperationalStatus,
  RoomStatus
} from "@prisma/client";

export const roomStatusOptions = [
  {
    value: RoomStatus.VACANT_CLEAN,
    label: "空净",
    className: "bg-emerald-50 text-emerald-700 ring-emerald-200"
  },
  {
    value: RoomStatus.VACANT_DIRTY,
    label: "空脏",
    className: "bg-amber-50 text-amber-700 ring-amber-200"
  },
  {
    value: RoomStatus.OCCUPIED,
    label: "入住中",
    className: "bg-blue-50 text-blue-700 ring-blue-200"
  },
  {
    value: RoomStatus.INACTIVE,
    label: "停用",
    className: "bg-slate-100 text-slate-700 ring-slate-200"
  }
] as const;

export function getRoomStatusLabel(status: RoomStatus) {
  return roomStatusOptions.find((item) => item.value === status)?.label ?? status;
}

export function getRoomStatusClassName(status: RoomStatus) {
  return (
    roomStatusOptions.find((item) => item.value === status)?.className ??
    "bg-slate-100 text-slate-700 ring-slate-200"
  );
}

export function getRoomLegacyStatus(status: RoomStatus) {
  if (status === RoomStatus.INACTIVE) {
    return {
      operationalStatus: RoomOperationalStatus.INACTIVE,
      cleanStatus: RoomCleanStatus.DIRTY
    };
  }

  if (status === RoomStatus.VACANT_DIRTY) {
    return {
      operationalStatus: RoomOperationalStatus.ACTIVE,
      cleanStatus: RoomCleanStatus.DIRTY
    };
  }

  return {
    operationalStatus: RoomOperationalStatus.ACTIVE,
    cleanStatus: RoomCleanStatus.CLEAN
  };
}
