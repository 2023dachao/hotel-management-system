import { z } from "zod";

const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;

function nullableText(max: number, message: string) {
  return z.preprocess(
    (value) => (value === null || value === undefined ? "" : value),
    z
      .string({
        invalid_type_error: "请输入文本内容"
      })
      .trim()
      .max(max, message)
  );
}

const nullableUrl = z.preprocess(
  (value) => (value === null || value === undefined ? "" : value),
  z
    .string({
      invalid_type_error: "酒店 Logo 地址必须是文本"
    })
    .trim()
    .max(1000, "酒店 Logo 地址不能超过 1000 个字符")
    .refine(
      (value) => value === "" || isValidUrl(value),
      "酒店 Logo 地址格式不正确"
    )
);

const booleanValue = (message: string) =>
  z.preprocess((value) => {
    if (typeof value === "boolean") {
      return value;
    }

    if (value === "true") {
      return true;
    }

    if (value === "false") {
      return false;
    }

    return value;
  }, z.boolean({ invalid_type_error: message }));

const moneyValue = z.preprocess(
  (value) => {
    if (value === "" || value === null || value === undefined) {
      return Number.NaN;
    }

    return value;
  },
  z.coerce
    .number({
      invalid_type_error: "默认押金必须是数字"
    })
    .finite("默认押金必须是数字")
    .min(0, "默认押金不能小于 0")
    .max(9999999, "默认押金金额过大")
);

export const settingsUpdateSchema = z.object({
  hotelName: z
    .string({
      invalid_type_error: "酒店名称必须是文本"
    })
    .trim()
    .min(1, "请输入酒店名称")
    .max(120, "酒店名称不能超过 120 个字符"),
  logoUrl: nullableUrl,
  address: nullableText(500, "酒店地址不能超过 500 个字符"),
  frontDeskPhone: nullableText(30, "前台电话不能超过 30 个字符"),
  contactName: nullableText(50, "联系人不能超过 50 个字符"),
  defaultCheckInTime: z
    .string({
      invalid_type_error: "默认入住时间必须是 HH:mm 格式"
    })
    .regex(timePattern, "默认入住时间格式应为 HH:mm"),
  defaultCheckOutTime: z
    .string({
      invalid_type_error: "默认退房时间必须是 HH:mm 格式"
    })
    .regex(timePattern, "默认退房时间格式应为 HH:mm"),
  defaultDepositAmount: moneyValue,
  enableDeposit: booleanValue("是否启用押金必须是布尔值"),
  enableReservation: booleanValue("是否启用预订必须是布尔值"),
  enableFinance: booleanValue("是否启用财务统计必须是布尔值"),
  receiptTitle: nullableText(120, "小票抬头不能超过 120 个字符"),
  receiptFooter: nullableText(1000, "小票底部说明不能超过 1000 个字符"),
  remark: nullableText(500, "备注不能超过 500 个字符")
});

export type SettingsUpdateValues = z.infer<typeof settingsUpdateSchema>;

function isValidUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}
