import { apiError, apiSuccess } from "@/lib/api-response";
import { getCurrentUser } from "@/lib/auth";
import { requireApiPermission } from "@/lib/permissions";
import {
  serializeFinanceTransaction,
  type FinanceFilters
} from "@/lib/finance-api";
import {
  getFinanceOverview,
  listFinanceTransactions
} from "@/lib/finance-queries";
import { financeQuerySchema } from "@/lib/validations/finance";

export async function GET(request: Request) {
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

  const requestUrl = new URL(request.url);
  const parsed = financeQuerySchema.safeParse({
    startDate: requestUrl.searchParams.get("startDate") || undefined,
    endDate: requestUrl.searchParams.get("endDate") || undefined,
    paymentMethod: requestUrl.searchParams.get("paymentMethod") || undefined,
    businessType: requestUrl.searchParams.get("businessType") || undefined
  });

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

  const filters = parsed.data as FinanceFilters;
  const [overview, transactions] = await Promise.all([
    getFinanceOverview(user.hotelId!),
    listFinanceTransactions(user.hotelId!, filters)
  ]);

  return apiSuccess(request, {
    overview,
    items: transactions.map(serializeFinanceTransaction)
  });
}
