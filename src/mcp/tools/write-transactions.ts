import { z } from "zod";
import type { JsonToolResult } from "../format.js";
import type { ToolDefinition } from "../tool-registry.js";
import type { ZenMoneyWriteServiceLike } from "../write-tools.js";
import {
  asWriteToolResult,
  type DeleteArgs,
  idExpectedSchema,
  rawEntitySchema,
  type UpdateArgs,
  updateSchema
} from "./write-common.js";

const expenseSchema = {
  accountId: z.string(),
  amount: z.number().positive(),
  date: z.string(),
  tagIds: z.array(z.string()).nullable().optional(),
  merchantId: z.string().nullable().optional(),
  payee: z.string().nullable().optional(),
  comment: z.string().nullable().optional()
};

const transferSchema = {
  fromAccountId: z.string(),
  toAccountId: z.string(),
  outcomeAmount: z.number().positive(),
  incomeAmount: z.number().positive().optional(),
  date: z.string(),
  comment: z.string().nullable().optional()
};

export type WriteTransactionToolHandlers = ReturnType<
  typeof createWriteTransactionToolHandlers
>;

export function createWriteTransactionToolHandlers(writeService: ZenMoneyWriteServiceLike) {
  return {
    transactions_create: (args: Record<string, unknown>): Promise<JsonToolResult> =>
      asWriteToolResult(() => writeService.createTransaction(args)),

    transactions_create_expense: (args: Record<string, unknown>): Promise<JsonToolResult> =>
      asWriteToolResult(() => writeService.createExpense(args)),

    transactions_create_income: (args: Record<string, unknown>): Promise<JsonToolResult> =>
      asWriteToolResult(() => writeService.createIncome(args)),

    transactions_create_transfer: (args: Record<string, unknown>): Promise<JsonToolResult> =>
      asWriteToolResult(() => writeService.createTransfer(args)),

    transactions_update: (args: UpdateArgs): Promise<JsonToolResult> =>
      asWriteToolResult(() => writeService.updateTransaction(args)),

    transactions_delete: (args: DeleteArgs): Promise<JsonToolResult> =>
      asWriteToolResult(() => writeService.deleteTransaction(args))
  };
}

export function createWriteTransactionToolDefinitions(
  handlers: WriteTransactionToolHandlers
): ToolDefinition[] {
  return [
    {
      name: "transactions_create",
      title: "ZenMoney Create Transaction",
      description: "Create a raw ZenMoney transaction.",
      inputSchema: rawEntitySchema,
      handler: handlers.transactions_create
    },
    {
      name: "transactions_create_expense",
      title: "ZenMoney Create Expense",
      description: "Create an expense transaction.",
      inputSchema: expenseSchema,
      handler: handlers.transactions_create_expense
    },
    {
      name: "transactions_create_income",
      title: "ZenMoney Create Income",
      description: "Create an income transaction.",
      inputSchema: expenseSchema,
      handler: handlers.transactions_create_income
    },
    {
      name: "transactions_create_transfer",
      title: "ZenMoney Create Transfer",
      description: "Create a transfer transaction.",
      inputSchema: transferSchema,
      handler: handlers.transactions_create_transfer
    },
    {
      name: "transactions_update",
      title: "ZenMoney Update Transaction",
      description: "Update a transaction after expectedChanged validation.",
      inputSchema: updateSchema,
      handler: handlers.transactions_update
    },
    {
      name: "transactions_delete",
      title: "ZenMoney Delete Transaction",
      description: "Soft-delete a transaction after expectedChanged validation.",
      inputSchema: idExpectedSchema,
      handler: handlers.transactions_delete
    }
  ];
}
