import { ZenMoneyApiError } from "../zenmoney/client.js";
import type { ZenMoneySnapshot } from "../zenmoney/snapshot.js";

export type BudgetStatusArgs = {
  month: string;
  tagId: string;
  includeChildren?: boolean;
  userId?: number;
};

const MONTH_PATTERN = /^\d{4}-\d{2}$/;
const UNLOCKED_BUDGET_NOTE =
  "Budget outcome is unlocked; ZenMoney may include planned operations in the app forecast.";

export function getBudgetStatus(snapshot: ZenMoneySnapshot, args: BudgetStatusArgs) {
  const { dateFrom, dateTo } = monthDateRange(args.month);
  const tag = snapshot.getTag(args.tagId);
  if (!tag) {
    throw new ZenMoneyApiError(`Tag not found: ${args.tagId}`);
  }

  const userId = args.userId ?? snapshot.getPrimaryUser()?.id;
  if (userId === undefined) {
    throw new ZenMoneyApiError("ZenMoney user cannot be resolved for budget status.");
  }

  const includeChildren = args.includeChildren ?? true;
  const childTagIds = includeChildren
    ? snapshot.listChildTags(args.tagId).map((child) => child.id)
    : [];
  const matchedTagIds = [args.tagId, ...childTagIds];
  const spending = snapshot.sumOutcomeSpending({
    dateFrom,
    dateTo,
    tagIds: matchedTagIds
  });

  const base = {
    month: args.month,
    userId,
    tagId: args.tagId,
    tagTitle: tag.title ?? null,
    includeChildren,
    matchedTagIds,
    spent: spending.spent,
    transactionCount: spending.transactionCount
  };
  const budget = snapshot.getBudget({ month: args.month, tagId: args.tagId, userId });

  if (!budget) {
    return {
      status: "not_found",
      ...base,
      message: "Budget is not configured for this category and month."
    };
  }

  const budgetAmount = Number(budget.outcome ?? 0);
  const remaining = budgetAmount - spending.spent;
  const outcomeLock = budget.outcomeLock === true;

  return {
    status: "found",
    ...base,
    budget: budgetAmount,
    remaining,
    overspent: remaining < 0,
    outcomeLock,
    budgetMode: outcomeLock ? "locked" : "unlocked",
    ...(outcomeLock ? {} : { note: UNLOCKED_BUDGET_NOTE })
  };
}

function monthDateRange(month: string): { dateFrom: string; dateTo: string } {
  if (!MONTH_PATTERN.test(month)) {
    throw new ZenMoneyApiError("month must be in YYYY-MM format");
  }

  const year = Number(month.slice(0, 4));
  const monthNumber = Number(month.slice(5, 7));
  if (monthNumber < 1 || monthNumber > 12) {
    throw new ZenMoneyApiError("month must be in YYYY-MM format");
  }

  const lastDay = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  return {
    dateFrom: `${month}-01`,
    dateTo: `${month}-${String(lastDay).padStart(2, "0")}`
  };
}
