import { z } from "zod";
import type { ZenMoneySnapshot } from "../zenmoney/snapshot.js";
import type { SnapshotStatus } from "../zenmoney/snapshot.js";
import type {
  ZenMoneySuggestRequest,
  ZenMoneySuggestResponse
} from "../zenmoney/types.js";
import { getBudgetStatus, type BudgetStatusArgs } from "./budget-status.js";
import { asToolResult, assertInitialized, type JsonToolResult } from "./format.js";

type SyncServiceLike = {
  sync(options?: { full?: boolean }): Promise<SnapshotStatus>;
  getStatus(): SnapshotStatus;
};

type ToolRegistrar = {
  registerTool(name: string, config: Record<string, unknown>, callback: (...args: any[]) => unknown): unknown;
};

export type ZenMoneyToolDependencies = {
  syncService: SyncServiceLike;
  snapshot: ZenMoneySnapshot;
  suggest(request: ZenMoneySuggestRequest): Promise<ZenMoneySuggestResponse>;
  writeToolsEnabled?: boolean;
};

export type ZenMoneyToolHandlers = ReturnType<typeof createZenMoneyToolHandlers>;

export function createZenMoneyToolHandlers(dependencies: ZenMoneyToolDependencies) {
  const { syncService, snapshot, suggest } = dependencies;

  return {
    zenmoney_sync: (args: { full?: boolean }): Promise<JsonToolResult> =>
      asToolResult(() => syncService.sync({ full: args.full ?? false })),

    zenmoney_cache_status: (_args: Record<string, never>): Promise<JsonToolResult> =>
      asToolResult(() => ({
        ...syncService.getStatus(),
        writeToolsEnabled: dependencies.writeToolsEnabled ?? false
      })),

    zenmoney_list_accounts: (args: { includeArchived?: boolean }): Promise<JsonToolResult> =>
      asToolResult(() => {
        assertInitialized(snapshot.getStatus().initialized);
        return snapshot.listAccounts({ includeArchived: args.includeArchived });
      }),

    zenmoney_list_transactions: (args: {
      dateFrom?: string;
      dateTo?: string;
      accountId?: string;
      tagId?: string;
      merchantId?: string;
      payee?: string;
      includeDeleted?: boolean;
      limit?: number;
    }): Promise<JsonToolResult> =>
      asToolResult(() => {
        assertInitialized(snapshot.getStatus().initialized);
        return snapshot.listTransactions(args);
      }),

    zenmoney_get_transaction: (args: { id: string }): Promise<JsonToolResult> =>
      asToolResult(() => {
        assertInitialized(snapshot.getStatus().initialized);
        return snapshot.getTransaction(args.id) ?? null;
      }),

    zenmoney_list_tags: (args: { includeArchived?: boolean }): Promise<JsonToolResult> =>
      asToolResult(() => {
        assertInitialized(snapshot.getStatus().initialized);
        return snapshot.listTags({ includeArchived: args.includeArchived });
      }),

    zenmoney_list_merchants: (args: { query?: string; limit?: number }): Promise<JsonToolResult> =>
      asToolResult(() => {
        assertInitialized(snapshot.getStatus().initialized);
        return snapshot.listMerchants(args);
      }),

    zenmoney_list_budgets: (args: {
      month?: string;
      tagId?: string | null;
      userId?: number;
    }): Promise<JsonToolResult> =>
      asToolResult(() => {
        assertInitialized(snapshot.getStatus().initialized);
        return snapshot.listBudgets(args);
      }),

    zenmoney_get_budget_status: (args: BudgetStatusArgs): Promise<JsonToolResult> =>
      asToolResult(() => {
        assertInitialized(snapshot.getStatus().initialized);
        return getBudgetStatus(snapshot, args);
      }),

    zenmoney_suggest_transaction: (args: ZenMoneySuggestRequest): Promise<JsonToolResult> =>
      asToolResult(() => suggest(args))
  };
}

export function registerZenMoneyTools(
  server: ToolRegistrar,
  handlers: ZenMoneyToolHandlers
): void {
  server.registerTool(
    "zenmoney_sync",
    {
      title: "ZenMoney Sync",
      description: "Synchronize the in-memory ZenMoney snapshot.",
      inputSchema: { full: z.boolean().optional() }
    },
    handlers.zenmoney_sync
  );

  server.registerTool(
    "zenmoney_cache_status",
    {
      title: "ZenMoney Cache Status",
      description: "Return memory cache initialization and synchronization status.",
      inputSchema: {}
    },
    handlers.zenmoney_cache_status
  );

  server.registerTool(
    "zenmoney_list_accounts",
    {
      title: "ZenMoney Accounts",
      description: "List accounts from the in-memory ZenMoney snapshot.",
      inputSchema: { includeArchived: z.boolean().optional() }
    },
    handlers.zenmoney_list_accounts
  );

  server.registerTool(
    "zenmoney_list_transactions",
    {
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
      }
    },
    handlers.zenmoney_list_transactions
  );

  server.registerTool(
    "zenmoney_get_transaction",
    {
      title: "ZenMoney Transaction",
      description: "Get one transaction by id from the in-memory ZenMoney snapshot.",
      inputSchema: { id: z.string() }
    },
    handlers.zenmoney_get_transaction
  );

  server.registerTool(
    "zenmoney_list_tags",
    {
      title: "ZenMoney Tags",
      description: "List tags/categories from the in-memory ZenMoney snapshot.",
      inputSchema: { includeArchived: z.boolean().optional() }
    },
    handlers.zenmoney_list_tags
  );

  server.registerTool(
    "zenmoney_list_merchants",
    {
      title: "ZenMoney Merchants",
      description: "List merchants from the in-memory ZenMoney snapshot.",
      inputSchema: {
        query: z.string().optional(),
        limit: z.number().int().positive().optional()
      }
    },
    handlers.zenmoney_list_merchants
  );

  server.registerTool(
    "zenmoney_list_budgets",
    {
      title: "ZenMoney Budgets",
      description: "List budgets from the in-memory ZenMoney snapshot.",
      inputSchema: {
        month: z.string().optional(),
        tagId: z.string().nullable().optional(),
        userId: z.number().int().optional()
      }
    },
    handlers.zenmoney_list_budgets
  );

  server.registerTool(
    "zenmoney_get_budget_status",
    {
      title: "ZenMoney Budget Status",
      description: "Calculate read-only spending and remaining amount for a category budget.",
      inputSchema: {
        month: z.string(),
        tagId: z.string(),
        includeChildren: z.boolean().optional(),
        userId: z.number().int().optional()
      }
    },
    handlers.zenmoney_get_budget_status
  );

  server.registerTool(
    "zenmoney_suggest_transaction",
    {
      title: "ZenMoney Suggest Transaction",
      description: "Ask ZenMoney to suggest transaction payee, merchant, or tags.",
      inputSchema: {
        payee: z.string().optional(),
        merchant: z.string().optional(),
        amount: z.number().optional(),
        accountId: z.string().optional(),
        date: z.string().optional()
      }
    },
    handlers.zenmoney_suggest_transaction
  );
}
