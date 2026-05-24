import { z } from "zod";
import {
  operationModuleOptions,
  operationTypeOptions
} from "@/lib/operation-log-constants";

const moduleCodes = operationModuleOptions.map((item) => item.value) as [
  string,
  ...string[]
];
const operationTypes = operationTypeOptions.map((item) => item.value) as [
  string,
  ...string[]
];

const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "日期格式应为 YYYY-MM-DD");

export const operationLogQuerySchema = z.object({
  employeeId: z.string().uuid().optional(),
  moduleCode: z.enum(moduleCodes).optional(),
  operationType: z.enum(operationTypes).optional(),
  startDate: dateSchema.optional(),
  endDate: dateSchema.optional()
});
