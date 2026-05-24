export const operationModuleOptions = [
  { value: "auth", label: "认证" },
  { value: "rooms", label: "房间管理" },
  { value: "room-types", label: "房型管理" },
  { value: "check-ins", label: "入住管理" },
  { value: "check-outs", label: "退房管理" },
  { value: "reservations", label: "预订管理" },
  { value: "guests", label: "客户管理" },
  { value: "employees", label: "员工管理" },
  { value: "finance", label: "财务统计" },
  { value: "reports", label: "报表中心" },
  { value: "backups", label: "数据备份" },
  { value: "settings", label: "系统设置" },
  { value: "platform-hotels", label: "平台酒店管理" },
  { value: "platform-accounts", label: "平台账号管理" },
  { value: "platform-reports", label: "平台报表概览" },
  { value: "platform-backups", label: "平台数据备份" },
  { value: "platform-settings", label: "平台酒店设置查看" }
] as const;

export const operationTypeOptions = [
  { value: "LOGIN_SUCCESS", label: "登录成功" },
  { value: "LOGIN_FAILED", label: "登录失败" },
  { value: "CREATE", label: "新增" },
  { value: "UPDATE", label: "编辑" },
  { value: "DELETE", label: "删除" },
  { value: "CHECK_IN", label: "办理入住" },
  { value: "CHECK_OUT", label: "办理退房" },
  { value: "CANCEL", label: "取消" },
  { value: "RESERVATION_TO_CHECK_IN", label: "预订转入住" },
  { value: "ENABLE", label: "启用" },
  { value: "DISABLE", label: "禁用" },
  { value: "RESET_PASSWORD", label: "重置密码" },
  { value: "ROOM_FEE_INCOME", label: "房费收入" },
  { value: "DEPOSIT_COLLECTED", label: "押金收取" },
  { value: "DEPOSIT_REFUNDED", label: "押金退还" },
  { value: "DEPOSIT_DEDUCTION", label: "押金扣款" },
  { value: "DAMAGE_COMPENSATION", label: "损坏赔偿" },
  { value: "EXTRA_CONSUMPTION", label: "额外消费" },
  { value: "RESERVATION_PREPAY", label: "预订预付款" },
  { value: "REFUND", label: "退款" },
  { value: "SUPPLEMENT", label: "补收金额" },
  { value: "CHECK_IN_DEPOSIT", label: "入住押金" },
  { value: "CHECK_OUT_SETTLEMENT", label: "退房结算" },
  { value: "EXPORT", label: "导出" },
  { value: "BACKUP_EXPORT", label: "导出备份" },
  { value: "RESTORE_VALIDATE", label: "恢复预检" }
] as const;

export type OperationModuleCode =
  (typeof operationModuleOptions)[number]["value"];

export type OperationTypeCode =
  (typeof operationTypeOptions)[number]["value"];

export const operationModuleLabelMap = Object.fromEntries(
  operationModuleOptions.map((item) => [item.value, item.label])
) as Record<OperationModuleCode, string>;

export const operationTypeLabelMap = Object.fromEntries(
  operationTypeOptions.map((item) => [item.value, item.label])
) as Record<OperationTypeCode, string>;
