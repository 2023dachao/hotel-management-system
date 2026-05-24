import { z } from "zod";

export const roomStatusValues = [
  "VACANT_CLEAN",
  "VACANT_DIRTY",
  "OCCUPIED",
  "INACTIVE"
] as const;

export const roomSchema = z.object({
  roomNo: z
    .string()
    .trim()
    .min(1, "请输入房间号")
    .max(30, "房间号不能超过 30 个字符"),
  roomTypeId: z.string().uuid("请选择有效房型"),
  floor: z
    .string()
    .trim()
    .max(20, "楼层不能超过 20 个字符")
    .optional()
    .or(z.literal("")),
  status: z.enum(roomStatusValues),
  remark: z
    .string()
    .trim()
    .max(500, "备注不能超过 500 个字符")
    .optional()
    .or(z.literal(""))
});

export type RoomFormValues = z.infer<typeof roomSchema>;
export type RoomStatusValue = RoomFormValues["status"];
