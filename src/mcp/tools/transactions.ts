import { z } from "zod";
import type { ZenMoneySnapshot } from "../../zenmoney/snapshot.js";
import type {
  ZenMoneySuggestRequest,
  ZenMoneySuggestResponse
} from "../../zenmoney/types.js";
import type { JsonToolResult } from "../format.js";
import { asToolResult, assertInitialized } from "../format.js";
import type { ToolDefinition } from "../tool-registry.js";

type TransactionListArgs = {
  dateFrom?: string;
  dateTo?: string;
  accountId?: string;
  tagId?: string;
  merchantId?: string;
  payee?: string;
  includeDeleted?: boolean;
  limit?: number;
};

export type TransactionToolHandlers = ReturnType<typeof createTransactionToolHandlers>;

export function createTransactionToolHandlers(dependencies: {
  snapshot: ZenMoneySnapshot;
  suggest(request: ZenMoneySuggestRequest): Promise<ZenMoneySuggestResponse>;
}) {
  const { snapshot, suggest } = dependencies;

  return {
    transactions_list: (args: TransactionListArgs): Promise<JsonToolResult> =>
      asToolResult(() => {
        assertInitialized(snapshot.getStatus().initialized);
        return snapshot.listTransactions(args);
      }),

    transactions_get: (args: { id: string }): Promise<JsonToolResult> =>
      asToolResult(() => {
        assertInitialized(snapshot.getStatus().initialized);
        return snapshot.getTransaction(args.id) ?? null;
      }),

    transactions_suggest: (args: ZenMoneySuggestRequest): Promise<JsonToolResult> =>
      asToolResult(() => suggest(args))
  };
}

export function createTransactionToolDefinitions(
  handlers: TransactionToolHandlers
): ToolDefinition[] {
  return [
    {
      name: "transactions_list",
      title: "ZenMoney Transactions",
      description: "List transactions from the in-memory ZenMoney snapshot.",
      inputSchema: {
        dateFrom: z.string().optional(),
        dateTo: z.string().optional(),
        accountId: z.string().optional(),
        tagId: z.string().optional(),
        merchantId: z.string().optional(),
        payee: z.string().optional(),
        includeDeleted: z.boolean().optional(),
        limit: z.number().int().positive().optional()
      },
      handler: handlers.transactions_list
    },
    {
      name: "transactions_get",
      title: "ZenMoney Transaction",
      description: "Get one transaction by id from the in-memory ZenMoney snapshot.",
      inputSchema: { id: z.string() },
      handler: handlers.transactions_get
    },
    {
      name: "transactions_suggest",
      title: "ZenMoney Suggest Transaction",
      description: "Ask ZenMoney to suggest transaction payee, merchant, or tags.",
      inputSchema: {
        payee: z.string().optional(),
        merchant: z.string().optional(),
        amount: z.number().optional(),
        accountId: z.string().optional(),
        date: z.string().optional()
      },
      handler: handlers.transactions_suggest
    }
  ];
}
