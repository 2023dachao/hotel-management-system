import {
  Prisma,
  RoomCleanStatus,
  RoomOperationalStatus,
  RoomStatus
} from "@prisma/client";
import { z } from "zod";
import { apiError, apiSuccess } from "@/lib/api-response";
import { getCurrentUser, type CurrentUser } from "@/lib/auth";
import { createCheckInNo } from "@/lib/check-in-api";
import { createFinanceTransaction } from "@/lib/finance-api";
import { logUserOperation } from "@/lib/operation-log";
import { requireApiPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import {
  createReservationNo,
  handleReservationMutationError,
  ReservationConflictError,
  ReservationRoomUnavailableError,
  ReservationStateError,
  serializeReservation,
  serializeRoomTypeOption,
  type ReservationRoomOption,
  type ReservationRoomTypeOption,
  type ReservationRow
} from "@/lib/reservation-api";
import { toNumber } from "@/lib/room-type-api";
import {
  reservationActionSchema,
  reservationSchema,
  reservationUpdateSchema
} from "@/lib/validations/reservation";

type QueryClient = Prisma.TransactionClient | typeof prisma;

type GuestIdentityRow = {
  guestId: string;
};

type CountRow = {
  count: number;
};

type ReservationForCheckIn = ReservationRow & {
  basePrice: unknown;
};

export async function GET(request: Request) {
  const user = await getCurrentUser();

  if (!user) {
    return unauthorized(request);
  }

  const permissionError = requireApiPermission(request, user, "reservations.view", "没有查看预订权限");

  if (permissionError) {
    return permissionError;
  }

  const [reservations, roomTypes, rooms] = await Promise.all([
    listReservations(prisma, user.hotelId!),
    listRoomTypes(user.hotelId!),
    listRooms(user.hotelId!)
  ]);

  return apiSuccess(request, {
    items: reservations.map(serializeReservation),
    roomTypes: roomTypes.map(serializeRoomTypeOption),
    rooms
  });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();

  if (!user) {
    return unauthorized(request);
  }

  const permissionError = requireApiPermission(request, user, "reservations.create", "没有新增预订权限");

  if (permissionError) {
    return permissionError;
  }

  const body = await request.json().catch(() => null);
  const parsed = reservationSchema.safeParse(body);

  if (!parsed.success) {
    return validationError(request, parsed.error);
  }

  const now = new Date();
  const reservationId = crypto.randomUUID();
  const guestId = crypto.randomUUID();
  const roomId = parsed.data.roomId || null;

  try {
    const created = await prisma.$transaction(
      async (tx) => {
        await ensureRoomTypeExists(tx, parsed.data.roomTypeId, user.hotelId!);

        if (roomId) {
          await ensureRoomBelongsToRoomType(
            tx,
            roomId,
            parsed.data.roomTypeId,
            user.hotelId!
          );
          await ensureNoRoomReservationConflict(tx, {
            hotelId: user.hotelId!,
            roomId,
            expectedCheckInDate: parsed.data.expectedCheckInDate,
            expectedCheckOutDate: parsed.data.expectedCheckOutDate
          });
        }

        const actualGuestId = await upsertGuest(tx, {
          guestId,
          hotelId: user.hotelId!,
          guestName: parsed.data.guestName,
          phone: parsed.data.phone,
          idCardNo: parsed.data.idCardNo,
          source: parsed.data.source,
          updatedAt: now
        });

        await tx.$executeRaw`
          INSERT INTO reservations (
            reservation_id,
            hotel_id,
            reservation_no,
            guest_id,
            room_type_id,
            room_id,
            expected_check_in_date,
            expected_check_out_date,
            stay_days,
            guest_count,
            source,
            prepaid_amount,
            status,
            remark,
            created_by,
            created_at,
            updated_at
          )
          VALUES (
            ${reservationId}::uuid,
            ${user.hotelId!}::uuid,
            ${createReservationNo(now)},
            ${actualGuestId}::uuid,
            ${parsed.data.roomTypeId}::uuid,
            ${roomId}::uuid,
            ${parsed.data.expectedCheckInDate}::date,
            ${parsed.data.expectedCheckOutDate}::date,
            ${parsed.data.stayDays},
            ${parsed.data.guestCount},
            ${parsed.data.source},
            ${parsed.data.prepaidAmount},
            'pending'::reservation_status,
            ${parsed.data.remark || null},
            ${user.employeeId}::uuid,
            ${now},
            ${now}
          )
        `;

        await createFinanceTransaction(tx, {
          hotelId: user.hotelId!,
          businessType: "RESERVATION_PREPAY",
          incomeAmount: parsed.data.prepaidAmount,
          isRevenue: false,
          paymentMethod: parsed.data.paymentMethod,
          roomId,
          guestId: actualGuestId,
          reservationId,
          remark: parsed.data.remark || "预订预付",
          createdById: user.employeeId,
          createdAt: now
        });

        const reservation = await getReservationById(
          tx,
          reservationId,
          user.hotelId!
        );

        await logUserOperation(tx, request, user, {
          moduleCode: "reservations",
          operationType: "CREATE",
          operationObject: reservation.reservationNo,
          operationContent: `新增预订：客户 ${reservation.guestName}，房型 ${reservation.roomTypeName}`
        });

        return reservation;
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable
      }
    );

    return apiSuccess(request, serializeReservation(created), {
      status: 201
    });
  } catch (error) {
    return handleReservationMutationError(request, error);
  }
}

export async function PATCH(request: Request) {
  const user = await getCurrentUser();

  if (!user) {
    return unauthorized(request);
  }

  const body = await request.json().catch(() => null);
  const actionParsed = reservationActionSchema.safeParse(body);

  if (actionParsed.success) {
    if (actionParsed.data.action === "cancel") {
      const permissionError = requireApiPermission(request, user, "reservations.cancel", "没有取消预订权限");

      if (permissionError) {
        return permissionError;
      }

      return cancelReservation(request, actionParsed.data.reservationId, user);
    }

    const permissionError = requireApiPermission(request, user, "reservations.check-in", "没有预订转入住权限");

    if (permissionError) {
      return permissionError;
    }

    return convertReservationToCheckIn(request, {
      reservationId: actionParsed.data.reservationId,
      roomId: actionParsed.data.roomId,
      user
    });
  }

  const parsed = reservationUpdateSchema.safeParse(body);

  if (!parsed.success) {
    return validationError(request, parsed.error);
  }

  const permissionError = requireApiPermission(request, user, "reservations.update", "没有修改预订权限");

  if (permissionError) {
    return permissionError;
  }

  const roomId = parsed.data.roomId || null;
  const now = new Date();

  try {
    const updated = await prisma.$transaction(
      async (tx) => {
        const existing = await getReservationById(
          tx,
          parsed.data.reservationId,
          user.hotelId!
        );

        if (existing.status !== "pending") {
          throw new ReservationStateError("只有待入住预订可以编辑");
        }

        await ensureRoomTypeExists(tx, parsed.data.roomTypeId, user.hotelId!);

        if (roomId) {
          await ensureRoomBelongsToRoomType(
            tx,
            roomId,
            parsed.data.roomTypeId,
            user.hotelId!
          );
          await ensureNoRoomReservationConflict(tx, {
            hotelId: user.hotelId!,
            roomId,
            expectedCheckInDate: parsed.data.expectedCheckInDate,
            expectedCheckOutDate: parsed.data.expectedCheckOutDate,
            excludeReservationId: parsed.data.reservationId
          });
        }

        await upsertGuest(tx, {
          guestId: existing.guestId,
          hotelId: user.hotelId!,
          guestName: parsed.data.guestName,
          phone: parsed.data.phone,
          idCardNo: parsed.data.idCardNo,
          source: parsed.data.source,
          updatedAt: now
        });

        await tx.$executeRaw`
          UPDATE reservations
          SET
            room_type_id = ${parsed.data.roomTypeId}::uuid,
            room_id = ${roomId}::uuid,
            expected_check_in_date = ${parsed.data.expectedCheckInDate}::date,
            expected_check_out_date = ${parsed.data.expectedCheckOutDate}::date,
            stay_days = ${parsed.data.stayDays},
            guest_count = ${parsed.data.guestCount},
            source = ${parsed.data.source},
            prepaid_amount = ${parsed.data.prepaidAmount},
            remark = ${parsed.data.remark || null},
            updated_at = ${now}
          WHERE reservation_id = ${parsed.data.reservationId}::uuid
            AND hotel_id = ${user.hotelId!}::uuid
        `;

        const previousPrepaidAmount = toNumber(existing.prepaidAmount) ?? 0;
        const prepaidDelta = parsed.data.prepaidAmount - previousPrepaidAmount;

        if (prepaidDelta > 0) {
          await createFinanceTransaction(tx, {
            hotelId: user.hotelId!,
            businessType: "RESERVATION_PREPAY",
            incomeAmount: prepaidDelta,
            isRevenue: false,
            paymentMethod: parsed.data.paymentMethod,
            roomId,
            guestId: existing.guestId,
            reservationId: parsed.data.reservationId,
            remark: "预订预付金额调整",
            createdById: user.employeeId,
            createdAt: now
          });
        } else if (prepaidDelta < 0) {
          await createFinanceTransaction(tx, {
            hotelId: user.hotelId!,
            businessType: "REFUND",
            expenseAmount: Math.abs(prepaidDelta),
            isRevenue: false,
            paymentMethod: parsed.data.paymentMethod,
            roomId,
            guestId: existing.guestId,
            reservationId: parsed.data.reservationId,
            remark: "预订预付金额调整退款",
            createdById: user.employeeId,
            createdAt: now
          });
        }

        const reservation = await getReservationById(
          tx,
          parsed.data.reservationId,
          user.hotelId!
        );

        await logUserOperation(tx, request, user, {
          moduleCode: "reservations",
          operationType: "UPDATE",
          operationObject: reservation.reservationNo,
          operationContent: `编辑预订：客户 ${reservation.guestName}，房型 ${reservation.roomTypeName}`
        });

        return reservation;
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable
      }
    );

    return apiSuccess(request, serializeReservation(updated));
  } catch (error) {
    return handleReservationMutationError(request, error);
  }
}

function unauthorized(request: Request) {
  return apiError(request, {
    status: 401,
    code: "AUTH_TOKEN_INVALID",
    message: "登录状态无效或已过期"
  });
}

function validationError(request: Request, error: z.ZodError) {
  return apiError(request, {
    status: 400,
    code: "VALIDATION_ERROR",
    message: "请求参数不合法",
    fields: error.issues.map((issue) => ({
      field: issue.path.join("."),
      message: issue.message
    }))
  });
}

async function cancelReservation(
  request: Request,
  reservationId: string,
  user: CurrentUser
) {
  try {
    const updated = await prisma.$transaction(async (tx) => {
      const existing = await getReservationById(tx, reservationId, user.hotelId!);

      if (existing.status !== "pending") {
        throw new ReservationStateError("只有待入住预订可以取消");
      }

      await tx.$executeRaw`
        UPDATE reservations
        SET status = 'cancelled'::reservation_status,
            cancelled_at = ${new Date()},
            updated_at = ${new Date()}
        WHERE reservation_id = ${reservationId}::uuid
          AND hotel_id = ${user.hotelId!}::uuid
      `;

      const reservation = await getReservationById(tx, reservationId, user.hotelId!);

      await logUserOperation(tx, request, user, {
        moduleCode: "reservations",
        operationType: "CANCEL",
        operationObject: reservation.reservationNo,
        operationContent: `取消预订：客户 ${reservation.guestName}，房型 ${reservation.roomTypeName}`
      });

      return reservation;
    });

    return apiSuccess(request, serializeReservation(updated));
  } catch (error) {
    return handleReservationMutationError(request, error);
  }
}

async function convertReservationToCheckIn(
  request: Request,
  input: {
    reservationId: string;
    roomId?: string;
    user: CurrentUser;
  }
) {
  try {
    const converted = await prisma.$transaction(
      async (tx) => {
        const reservation = await getReservationForCheckIn(
          tx,
          input.reservationId,
          input.user.hotelId!
        );

        if (!reservation || reservation.status !== "pending") {
          throw new ReservationStateError("已取消或已入住的预订不能重复转入住");
        }

        const roomId = reservation.roomId ?? input.roomId;

        if (!roomId) {
          throw new ReservationStateError("该预订尚未分配房间，请先选择房间");
        }

        await ensureRoomBelongsToRoomType(
          tx,
          roomId,
          reservation.roomTypeId,
          input.user.hotelId!
        );
        await ensureNoRoomReservationConflict(tx, {
          hotelId: input.user.hotelId!,
          roomId,
          expectedCheckInDate: toDateOnly(reservation.expectedCheckInDate),
          expectedCheckOutDate: toDateOnly(reservation.expectedCheckOutDate),
          excludeReservationId: reservation.reservationId
        });

        const updatedRoom = await tx.room.updateMany({
          where: {
            roomId,
            hotelId: input.user.hotelId!,
            status: RoomStatus.VACANT_CLEAN
          },
          data: {
            status: RoomStatus.OCCUPIED,
            operationalStatus: RoomOperationalStatus.ACTIVE,
            cleanStatus: RoomCleanStatus.CLEAN
          }
        });

        if (updatedRoom.count !== 1) {
          throw new ReservationRoomUnavailableError();
        }

        const now = new Date();
        const checkInId = crypto.randomUUID();
        const checkInAt = now;
        const expectedCheckOutAt = new Date(reservation.expectedCheckOutDate);
        const roomFeeAmount =
          (toNumber(reservation.basePrice) ?? 0) * reservation.stayDays;

        await tx.$executeRaw`
          INSERT INTO check_ins (
            check_in_id,
            hotel_id,
            check_in_no,
            reservation_id,
            room_id,
            guest_id,
            check_in_at,
            expected_check_out_at,
            stay_days,
            deposit_amount,
            room_fee_amount,
            guest_count,
            status,
            remark,
            created_by,
            created_at,
            updated_at
          )
          VALUES (
            ${checkInId}::uuid,
            ${input.user.hotelId!}::uuid,
            ${createCheckInNo(now)},
            ${reservation.reservationId}::uuid,
            ${roomId}::uuid,
            ${reservation.guestId}::uuid,
            ${checkInAt},
            ${expectedCheckOutAt},
            ${reservation.stayDays},
            ${toNumber(reservation.prepaidAmount) ?? 0},
            ${roomFeeAmount},
            ${reservation.guestCount},
            'active'::check_in_status,
            ${reservation.remark},
            ${input.user.employeeId}::uuid,
            ${now},
            ${now}
          )
        `;

        await tx.$executeRaw`
          UPDATE reservations
          SET status = 'checked_in'::reservation_status,
              room_id = ${roomId}::uuid,
              checked_in_at = ${now},
              updated_at = ${now}
          WHERE reservation_id = ${reservation.reservationId}::uuid
            AND hotel_id = ${input.user.hotelId!}::uuid
        `;

        const converted = await getReservationById(
          tx,
          reservation.reservationId,
          input.user.hotelId!
        );

        await logUserOperation(tx, request, input.user, {
          moduleCode: "reservations",
          operationType: "RESERVATION_TO_CHECK_IN",
          operationObject: converted.reservationNo,
          operationContent: `预订转入住：房间 ${converted.roomNo ?? roomId}，客户 ${converted.guestName}`
        });

        return converted;
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable
      }
    );

    return apiSuccess(request, serializeReservation(converted));
  } catch (error) {
    return handleReservationMutationError(request, error);
  }
}

async function upsertGuest(
  tx: Prisma.TransactionClient,
  input: {
    guestId: string;
    hotelId: string;
    guestName: string;
    phone: string;
    idCardNo: string;
    source: string;
    updatedAt: Date;
  }
) {
  const existingGuests = await tx.$queryRaw<GuestIdentityRow[]>`
    SELECT guest_id AS "guestId"
    FROM guests
    WHERE hotel_id = ${input.hotelId}::uuid
      AND (
        id_card_no = ${input.idCardNo}
        OR phone = ${input.phone}
      )
    LIMIT 1
  `;

  const existingGuestId = existingGuests[0]?.guestId ?? input.guestId;

  await tx.$executeRaw`
    INSERT INTO guests (
      guest_id,
      hotel_id,
      guest_name,
      phone,
      id_card_no,
      gender,
      member_level,
      source,
      created_at,
      updated_at
    )
    VALUES (
      ${existingGuestId}::uuid,
      ${input.hotelId}::uuid,
      ${input.guestName},
      ${input.phone},
      ${input.idCardNo},
      'other'::guest_gender,
      'REGULAR',
      ${input.source},
      ${input.updatedAt},
      ${input.updatedAt}
    )
    ON CONFLICT (guest_id) DO UPDATE
    SET
      guest_name = EXCLUDED.guest_name,
      phone = EXCLUDED.phone,
      id_card_no = EXCLUDED.id_card_no,
      updated_at = EXCLUDED.updated_at
  `;

  return existingGuestId;
}

async function ensureRoomTypeExists(
  tx: Prisma.TransactionClient,
  roomTypeId: string,
  hotelId: string
) {
  const rows = await tx.$queryRaw<CountRow[]>`
    SELECT COUNT(*)::int AS "count"
    FROM room_types
    WHERE room_type_id = ${roomTypeId}::uuid
      AND hotel_id = ${hotelId}::uuid
      AND status = 'active'
  `;

  if ((rows[0]?.count ?? 0) !== 1) {
    throw new ReservationStateError("房型不存在或已停用");
  }
}

async function ensureRoomBelongsToRoomType(
  tx: Prisma.TransactionClient,
  roomId: string,
  roomTypeId: string,
  hotelId: string
) {
  const rows = await tx.$queryRaw<CountRow[]>`
    SELECT COUNT(*)::int AS "count"
    FROM rooms
    WHERE room_id = ${roomId}::uuid
      AND hotel_id = ${hotelId}::uuid
      AND room_type_id = ${roomTypeId}::uuid
  `;

  if ((rows[0]?.count ?? 0) !== 1) {
    throw new ReservationStateError("所选房间不属于该房型");
  }
}

async function ensureNoRoomReservationConflict(
  tx: Prisma.TransactionClient,
  input: {
    roomId: string;
    hotelId: string;
    expectedCheckInDate: string;
    expectedCheckOutDate: string;
    excludeReservationId?: string;
  }
) {
  const rows = await tx.$queryRaw<CountRow[]>`
    SELECT COUNT(*)::int AS "count"
    FROM reservations
    WHERE room_id = ${input.roomId}::uuid
      AND hotel_id = ${input.hotelId}::uuid
      AND status = 'pending'
      AND expected_check_in_date < ${input.expectedCheckOutDate}::date
      AND expected_check_out_date > ${input.expectedCheckInDate}::date
      AND (
        ${input.excludeReservationId ?? null}::uuid IS NULL
        OR reservation_id <> ${input.excludeReservationId ?? null}::uuid
      )
  `;

  if ((rows[0]?.count ?? 0) > 0) {
    throw new ReservationConflictError();
  }
}

async function listReservations(client: QueryClient, hotelId: string) {
  return client.$queryRaw<ReservationRow[]>`
    SELECT
      rs.reservation_id AS "reservationId",
      rs.reservation_no AS "reservationNo",
      rs.guest_id AS "guestId",
      g.guest_name AS "guestName",
      g.phone AS "phone",
      g.id_card_no AS "idCardNo",
      rs.room_type_id AS "roomTypeId",
      rt.room_type_name AS "roomTypeName",
      rs.room_id AS "roomId",
      r.room_no AS "roomNo",
      rs.expected_check_in_date AS "expectedCheckInDate",
      rs.expected_check_out_date AS "expectedCheckOutDate",
      rs.stay_days AS "stayDays",
      rs.guest_count AS "guestCount",
      rs.source AS "source",
      rs.prepaid_amount AS "prepaidAmount",
      rs.status::text AS "status",
      rs.remark AS "remark",
      rs.created_at AS "createdAt",
      rs.updated_at AS "updatedAt"
    FROM reservations rs
    INNER JOIN guests g ON g.guest_id = rs.guest_id
    INNER JOIN room_types rt ON rt.room_type_id = rs.room_type_id
    LEFT JOIN rooms r ON r.room_id = rs.room_id
    WHERE rs.hotel_id = ${hotelId}::uuid
    ORDER BY
      CASE rs.status
        WHEN 'pending' THEN 0
        WHEN 'checked_in' THEN 1
        WHEN 'no_show' THEN 2
        ELSE 3
      END,
      rs.expected_check_in_date ASC,
      rs.created_at DESC
  `;
}

async function getReservationById(
  client: QueryClient,
  reservationId: string,
  hotelId: string
) {
  const rows = await client.$queryRaw<ReservationRow[]>`
    SELECT
      rs.reservation_id AS "reservationId",
      rs.reservation_no AS "reservationNo",
      rs.guest_id AS "guestId",
      g.guest_name AS "guestName",
      g.phone AS "phone",
      g.id_card_no AS "idCardNo",
      rs.room_type_id AS "roomTypeId",
      rt.room_type_name AS "roomTypeName",
      rs.room_id AS "roomId",
      r.room_no AS "roomNo",
      rs.expected_check_in_date AS "expectedCheckInDate",
      rs.expected_check_out_date AS "expectedCheckOutDate",
      rs.stay_days AS "stayDays",
      rs.guest_count AS "guestCount",
      rs.source AS "source",
      rs.prepaid_amount AS "prepaidAmount",
      rs.status::text AS "status",
      rs.remark AS "remark",
      rs.created_at AS "createdAt",
      rs.updated_at AS "updatedAt"
    FROM reservations rs
    INNER JOIN guests g ON g.guest_id = rs.guest_id
    INNER JOIN room_types rt ON rt.room_type_id = rs.room_type_id
    LEFT JOIN rooms r ON r.room_id = rs.room_id
    WHERE rs.reservation_id = ${reservationId}::uuid
      AND rs.hotel_id = ${hotelId}::uuid
    LIMIT 1
  `;

  if (!rows[0]) {
    throw new ReservationStateError("预订不存在");
  }

  return rows[0];
}

async function getReservationForCheckIn(
  client: QueryClient,
  reservationId: string,
  hotelId: string
) {
  const rows = await client.$queryRaw<ReservationForCheckIn[]>`
    SELECT
      rs.reservation_id AS "reservationId",
      rs.reservation_no AS "reservationNo",
      rs.guest_id AS "guestId",
      g.guest_name AS "guestName",
      g.phone AS "phone",
      g.id_card_no AS "idCardNo",
      rs.room_type_id AS "roomTypeId",
      rt.room_type_name AS "roomTypeName",
      rt.base_price AS "basePrice",
      rs.room_id AS "roomId",
      r.room_no AS "roomNo",
      rs.expected_check_in_date AS "expectedCheckInDate",
      rs.expected_check_out_date AS "expectedCheckOutDate",
      rs.stay_days AS "stayDays",
      rs.guest_count AS "guestCount",
      rs.source AS "source",
      rs.prepaid_amount AS "prepaidAmount",
      rs.status::text AS "status",
      rs.remark AS "remark",
      rs.created_at AS "createdAt",
      rs.updated_at AS "updatedAt"
    FROM reservations rs
    INNER JOIN guests g ON g.guest_id = rs.guest_id
    INNER JOIN room_types rt ON rt.room_type_id = rs.room_type_id
    LEFT JOIN rooms r ON r.room_id = rs.room_id
    WHERE rs.reservation_id = ${reservationId}::uuid
      AND rs.hotel_id = ${hotelId}::uuid
    LIMIT 1
    FOR UPDATE OF rs
  `;

  return rows[0] ?? null;
}

async function listRoomTypes(hotelId: string) {
  return prisma.$queryRaw<ReservationRoomTypeOption[]>`
    SELECT
      room_type_id AS "roomTypeId",
      room_type_name AS "roomTypeName",
      base_price AS "basePrice",
      max_occupancy AS "maxOccupancy"
    FROM room_types
    WHERE hotel_id = ${hotelId}::uuid
      AND status = 'active'
    ORDER BY sort_order ASC, room_type_name ASC
  `;
}

async function listRooms(hotelId: string) {
  return prisma.$queryRaw<ReservationRoomOption[]>`
    SELECT
      r.room_id AS "roomId",
      r.room_no AS "roomNo",
      r.room_type_id AS "roomTypeId",
      rt.room_type_name AS "roomTypeName",
      r.floor AS "floor",
      r.status::text AS "status"
    FROM rooms r
    INNER JOIN room_types rt ON rt.room_type_id = r.room_type_id
    WHERE r.hotel_id = ${hotelId}::uuid
    ORDER BY r.sort_order ASC, r.room_no ASC
  `;
}

function toDateOnly(value: Date) {
  return value.toISOString().slice(0, 10);
}
