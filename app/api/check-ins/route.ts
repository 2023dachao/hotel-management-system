import {
  Prisma,
  RoomCleanStatus,
  RoomOperationalStatus,
  RoomStatus
} from "@prisma/client";
import { z } from "zod";
import { apiError, apiSuccess } from "@/lib/api-response";
import { getCurrentUser } from "@/lib/auth";
import {
  CheckInRoomUnavailableError,
  createCheckInNo,
  handleCheckInMutationError,
  serializeCheckIn,
  type CheckInRow
} from "@/lib/check-in-api";
import { createFinanceTransaction } from "@/lib/finance-api";
import { logUserOperation } from "@/lib/operation-log";
import { requireApiPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { toNumber } from "@/lib/room-type-api";
import { checkInSchema } from "@/lib/validations/check-in";

type GuestIdentityRow = {
  guestId: string;
};

type QueryClient = Prisma.TransactionClient | typeof prisma;

export async function GET(request: Request) {
  const user = await getCurrentUser();

  if (!user) {
    return unauthorized(request);
  }

  const permissionError = requireApiPermission(request, user, "check-ins.view", "没有查看入住权限");

  if (permissionError) {
    return permissionError;
  }

  const [checkIns, availableRooms] = await Promise.all([
    listActiveCheckIns(prisma, user.hotelId!),
    listAvailableRooms(user.hotelId!)
  ]);

  return apiSuccess(request, {
    items: checkIns.map(serializeCheckIn),
    availableRooms
  });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();

  if (!user) {
    return unauthorized(request);
  }

  const permissionError = requireApiPermission(request, user, "check-ins.create", "没有办理入住权限");

  if (permissionError) {
    return permissionError;
  }

  const body = await request.json().catch(() => null);
  const parsed = checkInSchema.safeParse(body);

  if (!parsed.success) {
    return validationError(request, parsed.error);
  }

  const now = new Date();
  const checkInId = crypto.randomUUID();
  const checkInNo = createCheckInNo(now);
  const guestId = crypto.randomUUID();
  const gender = parsed.data.gender.toLowerCase();
  const checkInAt = new Date(parsed.data.checkInAt);
  const expectedCheckOutAt = new Date(parsed.data.expectedCheckOutAt);

  try {
    const created = await prisma.$transaction(async (tx) => {
      const updatedRoom = await tx.room.updateMany({
        where: {
          roomId: parsed.data.roomId,
          hotelId: user.hotelId!,
          status: RoomStatus.VACANT_CLEAN
        },
        data: {
          status: RoomStatus.OCCUPIED,
          operationalStatus: RoomOperationalStatus.ACTIVE,
          cleanStatus: RoomCleanStatus.CLEAN
        }
      });

      if (updatedRoom.count !== 1) {
        throw new CheckInRoomUnavailableError();
      }

      const actualGuestId = await upsertGuest(tx, {
        guestId,
        hotelId: user.hotelId!,
        guestName: parsed.data.guestName,
        phone: parsed.data.phone,
        idCardNo: parsed.data.idCardNo,
        gender,
        remark: parsed.data.guestRemark || null,
        updatedAt: now
      });

      await tx.$executeRaw`
        INSERT INTO check_ins (
          check_in_id,
          hotel_id,
          check_in_no,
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
          ${user.hotelId!}::uuid,
          ${checkInNo},
          ${parsed.data.roomId}::uuid,
          ${actualGuestId}::uuid,
          ${checkInAt},
          ${expectedCheckOutAt},
          ${parsed.data.stayDays},
          ${parsed.data.depositAmount},
          ${parsed.data.roomFeeAmount},
          ${parsed.data.guestCount},
          'active'::check_in_status,
          ${parsed.data.remark || null},
          ${user.employeeId}::uuid,
          ${now},
          ${now}
        )
      `;

      await createFinanceTransaction(tx, {
        hotelId: user.hotelId!,
        businessType: "DEPOSIT_COLLECTED",
        incomeAmount: parsed.data.depositAmount,
        isRevenue: false,
        paymentMethod: parsed.data.paymentMethod,
        roomId: parsed.data.roomId,
        guestId: actualGuestId,
        checkInId,
        remark: parsed.data.remark || "押金收取",
        createdById: user.employeeId,
        createdAt: now
      });

      await createFinanceTransaction(tx, {
        hotelId: user.hotelId!,
        businessType: "ROOM_FEE_INCOME",
        incomeAmount: parsed.data.roomFeeAmount,
        isRevenue: true,
        paymentMethod: parsed.data.paymentMethod,
        roomId: parsed.data.roomId,
        guestId: actualGuestId,
        checkInId,
        remark: parsed.data.remark || "房费收入",
        createdById: user.employeeId,
        createdAt: now
      });

      const checkIn = await getCheckInById(tx, checkInId, user.hotelId!);

      await logUserOperation(tx, request, user, {
        moduleCode: "check-ins",
        operationType: "CHECK_IN",
        operationObject: checkIn.checkInNo,
        operationContent: `办理入住：房间 ${checkIn.roomNo}，客户 ${checkIn.guestName}`
      });

      return checkIn;
    });

    return apiSuccess(request, serializeCheckIn(created), {
      status: 201
    });
  } catch (error) {
    return handleCheckInMutationError(request, error);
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

async function upsertGuest(
  tx: Prisma.TransactionClient,
  input: {
    guestId: string;
    hotelId: string;
    guestName: string;
    phone: string;
    idCardNo: string;
    gender: string;
    remark: string | null;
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

  const existingGuestId = existingGuests[0]?.guestId;

  if (existingGuestId) {
    await tx.$executeRaw`
      UPDATE guests
      SET
        guest_name = ${input.guestName},
        phone = ${input.phone},
        id_card_no = ${input.idCardNo},
        gender = ${input.gender}::guest_gender,
        remark = ${input.remark},
        updated_at = ${input.updatedAt}
      WHERE guest_id = ${existingGuestId}::uuid
        AND hotel_id = ${input.hotelId}::uuid
    `;

    return existingGuestId;
  }

  await tx.$executeRaw`
    INSERT INTO guests (
      guest_id,
      hotel_id,
      guest_name,
      phone,
      id_card_no,
      gender,
      remark,
      member_level,
      source,
      created_at,
      updated_at
    )
    VALUES (
      ${input.guestId}::uuid,
      ${input.hotelId}::uuid,
      ${input.guestName},
      ${input.phone},
      ${input.idCardNo},
      ${input.gender}::guest_gender,
      ${input.remark},
      'REGULAR',
      'WALK_IN',
      ${input.updatedAt},
      ${input.updatedAt}
    )
  `;

  return input.guestId;
}

async function listAvailableRooms(hotelId: string) {
  const rooms = await prisma.room.findMany({
    where: {
      hotelId,
      status: RoomStatus.VACANT_CLEAN
    },
    orderBy: [
      {
        sortOrder: "asc"
      },
      {
        roomNo: "asc"
      }
    ],
    include: {
      roomType: true
    }
  });

  return rooms.map((room) => ({
    roomId: room.roomId,
    roomNo: room.roomNo,
    floor: room.floor,
    roomTypeName: room.roomType.roomTypeName,
    basePrice: toNumber(room.roomType.basePrice) ?? 0,
    maxOccupancy: room.roomType.maxOccupancy
  }));
}

async function listActiveCheckIns(client: QueryClient, hotelId: string) {
  return client.$queryRaw<CheckInRow[]>`
    SELECT
      ci.check_in_id AS "checkInId",
      ci.check_in_no AS "checkInNo",
      ci.room_id AS "roomId",
      r.room_no AS "roomNo",
      rt.room_type_name AS "roomTypeName",
      ci.guest_id AS "guestId",
      g.guest_name AS "guestName",
      g.phone AS "phone",
      g.id_card_no AS "idCardNo",
      g.gender::text AS "gender",
      g.remark AS "guestRemark",
      ci.check_in_at AS "checkInAt",
      ci.expected_check_out_at AS "expectedCheckOutAt",
      ci.stay_days AS "stayDays",
      ci.deposit_amount AS "depositAmount",
      ci.room_fee_amount AS "roomFeeAmount",
      ci.guest_count AS "guestCount",
      ci.remark AS "remark",
      ci.status::text AS "status",
      ci.created_at AS "createdAt"
    FROM check_ins ci
    INNER JOIN rooms r ON r.room_id = ci.room_id
    INNER JOIN room_types rt ON rt.room_type_id = r.room_type_id
    INNER JOIN guests g ON g.guest_id = ci.guest_id
    WHERE ci.hotel_id = ${hotelId}::uuid
      AND ci.status = 'active'
    ORDER BY ci.check_in_at DESC, ci.created_at DESC
  `;
}

async function getCheckInById(
  client: QueryClient,
  checkInId: string,
  hotelId: string
) {
  const rows = await client.$queryRaw<CheckInRow[]>`
    SELECT
      ci.check_in_id AS "checkInId",
      ci.check_in_no AS "checkInNo",
      ci.room_id AS "roomId",
      r.room_no AS "roomNo",
      rt.room_type_name AS "roomTypeName",
      ci.guest_id AS "guestId",
      g.guest_name AS "guestName",
      g.phone AS "phone",
      g.id_card_no AS "idCardNo",
      g.gender::text AS "gender",
      g.remark AS "guestRemark",
      ci.check_in_at AS "checkInAt",
      ci.expected_check_out_at AS "expectedCheckOutAt",
      ci.stay_days AS "stayDays",
      ci.deposit_amount AS "depositAmount",
      ci.room_fee_amount AS "roomFeeAmount",
      ci.guest_count AS "guestCount",
      ci.remark AS "remark",
      ci.status::text AS "status",
      ci.created_at AS "createdAt"
    FROM check_ins ci
    INNER JOIN rooms r ON r.room_id = ci.room_id
    INNER JOIN room_types rt ON rt.room_type_id = r.room_type_id
    INNER JOIN guests g ON g.guest_id = ci.guest_id
    WHERE ci.check_in_id = ${checkInId}::uuid
      AND ci.hotel_id = ${hotelId}::uuid
    LIMIT 1
  `;

  if (!rows[0]) {
    throw new CheckInRoomUnavailableError();
  }

  return rows[0];
}
