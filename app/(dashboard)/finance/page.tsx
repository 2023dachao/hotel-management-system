import { FinanceClient } from "@/components/finance/finance-client";
import {
  serializeFinanceTransaction
} from "@/lib/finance-api";
import {
  getFinanceOverview,
  listFinanceTransactions
} from "@/lib/finance-queries";
import { requirePagePermission } from "@/lib/permissions";

export default async function FinancePage() {
  const user = await requirePagePermission("finance.view");

  const [overview, transactions] = await Promise.all([
    getFinanceOverview(user.hotelId!),
    listFinanceTransactions(user.hotelId!)
  ]);

  return (
    <FinanceClient
      initialOverview={overview}
      initialTransactions={transactions.map(serializeFinanceTransaction)}
    />
  );
}
