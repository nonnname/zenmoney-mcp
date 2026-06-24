import type { ZenMoneySnapshot } from "../zenmoney/snapshot.js";
import type { SnapshotStatus } from "../zenmoney/snapshot.js";
import type {
  ZenMoneySuggestRequest,
  ZenMoneySuggestResponse
} from "../zenmoney/types.js";
import {
  createAccountToolDefinitions,
  createAccountToolHandlers
} from "./tools/accounts.js";
import {
  createBudgetToolDefinitions,
  createBudgetToolHandlers
} from "./tools/budgets.js";
import {
  createMerchantToolDefinitions,
  createMerchantToolHandlers
} from "./tools/merchants.js";
import {
  createSyncToolDefinitions,
  createSyncToolHandlers
} from "./tools/sync.js";
import {
  createTagToolDefinitions,
  createTagToolHandlers
} from "./tools/tags.js";
import {
  createTransactionToolDefinitions,
  createTransactionToolHandlers
} from "./tools/transactions.js";
import type { ToolRegistrar } from "./tool-registry.js";
import { registerToolDefinitions } from "./tool-registry.js";

type SyncServiceLike = {
  sync(options?: { full?: boolean }): Promise<SnapshotStatus>;
  getStatus(): SnapshotStatus;
};

export type ZenMoneyToolDependencies = {
  syncService: SyncServiceLike;
  snapshot: ZenMoneySnapshot;
  suggest(request: ZenMoneySuggestRequest): Promise<ZenMoneySuggestResponse>;
  writeToolsEnabled?: boolean;
};

export type ZenMoneyToolHandlers = ReturnType<typeof createZenMoneyToolHandlers>;

export function createZenMoneyToolHandlers(dependencies: ZenMoneyToolDependencies) {
  return {
    ...createSyncToolHandlers({
      syncService: dependencies.syncService,
      writeToolsEnabled: dependencies.writeToolsEnabled
    }),
    ...createAccountToolHandlers({ snapshot: dependencies.snapshot }),
    ...createTransactionToolHandlers({
      snapshot: dependencies.snapshot,
      suggest: dependencies.suggest
    }),
    ...createTagToolHandlers({ snapshot: dependencies.snapshot }),
    ...createMerchantToolHandlers({ snapshot: dependencies.snapshot }),
    ...createBudgetToolHandlers({ snapshot: dependencies.snapshot })
  };
}

export function registerZenMoneyTools(
  server: ToolRegistrar,
  handlers: ZenMoneyToolHandlers
): void {
  registerToolDefinitions(server, [
    ...createSyncToolDefinitions(handlers),
    ...createAccountToolDefinitions(handlers),
    ...createTransactionToolDefinitions(handlers),
    ...createTagToolDefinitions(handlers),
    ...createMerchantToolDefinitions(handlers),
    ...createBudgetToolDefinitions(handlers)
  ]);
}
