import { z } from "zod";

const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "日期格式应为 YYYY-MM-DD");

export const backupExportQuerySchema = z.object({
  startDate: dateSchema.optional(),
  endDate: dateSchema.optional()
});

export const platformBackupExportQuerySchema = backupExportQuerySchema.extend({
  hotelId: z.string().uuid("酒店 ID 不合法")
});

export const backupValidateSchema = z.object({
  confirmation: z.string().min(1, "请先完成风险确认"),
  backup: z.unknown()
});

export const platformBackupValidateSchema = backupValidateSchema.extend({
  targetHotelId: z.string().uuid("目标酒店 ID 不合法")
});

export type BackupExportQuery = z.infer<typeof backupExportQuerySchema>;
