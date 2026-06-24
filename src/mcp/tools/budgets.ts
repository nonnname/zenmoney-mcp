import { z } from "zod";
import type { ZenMoneySnapshot } from "../../zenmoney/snapshot.js";
import { getBudgetStatus, type BudgetStatusArgs } from "../budget-status.js";
import type { JsonToolResult } from "../format.js";
import { asToolResult, assertInitialized } from "../format.js";
import type { ToolDefinition } from "../tool-registry.js";

export type BudgetToolHandlers = ReturnType<typeof createBudgetToolHandlers>;

export function createBudgetToolHandlers(dependencies: { snapshot: ZenMoneySnapshot }) {
  const { snapshot } = dependencies;

  return {
    budgets_list: (args: {
      month?: string;
      tagId?: string | null;
      userId?: number;
    }): Promise<JsonToolResult> =>
      asToolResult(() => {
        assertInitialized(snapshot.getStatus().initialized);
        return snapshot.listBudgets(args);
      }),

    budgets_get_status: (args: BudgetStatusArgs): Promise<JsonToolResult> =>
      asToolResult(() => {
        assertInitialized(snapshot.getStatus().initialized);
        return getBudgetStatus(snapshot, args);
      })
  };
}

export function createBudgetToolDefinitions(
  handlers: BudgetToolHandlers
): ToolDefinition[] {
  return [
    {
      name: "budgets_list",
      title: "ZenMoney Budgets",
      description: "List budgets from the in-memory ZenMoney snapshot.",
      inputSchema: {
        month: z.string().optional(),
        tagId: z.string().nullable().optional(),
        userId: z.number().int().optional()
      },
      handler: handlers.budgets_list
    },
    {
      name: "budgets_get_status",
      title: "ZenMoney Budget Status",
      description: "Calculate read-only spending and remaining amount for a category budget.",
      inputSchema: {
        month: z.string(),
        tagId: z.string(),
        includeChildren: z.boolean().optional(),
        userId: z.number().int().optional()
      },
      handler: handlers.budgets_get_status
    }
  ];
}
