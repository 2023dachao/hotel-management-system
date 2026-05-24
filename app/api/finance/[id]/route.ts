import { z } from "zod";
import { apiError, apiSuccess } from "@/lib/api-response";
import { getCurrentUser } from "@/lib/auth";
import { requireApiPermission } from "@/lib/permissions";
import { serializeFinanceTransactionDetail } from "@/lib/finance-api";
import { getFinanceTransactionDetail } from "@/lib/finance-queries";

const financeTransactionIdSchema = z.string().uuid("流水 ID 不合法");

type RouteContext = {
  params: {
    id: string;
  };
};

export async function GET(request: Request, { params }: RouteContext) {
  const user = await getCurrentUser();

  if (!user) {
    return apiError(request, {
      status: 401,
      code: "AUTH_TOKEN_INVALID",
      message: "登录状态无效或已过期"
    });
  }

  const permissionError = requireApiPermission(request, user, "finance.view", "没有查看财务权限");

  if (permissionError) {
    return permissionError;
  }

  const parsed = financeTransactionIdSchema.safeParse(params.id);

  if (!parsed.success) {
    return apiError(request, {
      status: 400,
      code: "VALIDATION_ERROR",
      message: "请求参数不合法",
      fields: parsed.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message
      }))
    });
  }

  const transaction = await getFinanceTransactionDetail(parsed.data, user.hotelId!);

  if (!transaction) {
    return apiError(request, {
      status: 404,
      code: "FINANCE_TRANSACTION_NOT_FOUND",
      message: "财务流水不存在"
    });
  }

  return apiSuccess(request, serializeFinanceTransactionDetail(transaction));
}
