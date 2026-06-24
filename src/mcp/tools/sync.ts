import { z } from "zod";
import type { SnapshotStatus } from "../../zenmoney/snapshot.js";
import type { JsonToolResult } from "../format.js";
import { asToolResult } from "../format.js";
import type { ToolDefinition } from "../tool-registry.js";

type SyncServiceLike = {
  sync(options?: { full?: boolean }): Promise<SnapshotStatus>;
  getStatus(): SnapshotStatus;
};

export type SyncToolHandlers = ReturnType<typeof createSyncToolHandlers>;

export function createSyncToolHandlers(dependencies: {
  syncService: SyncServiceLike;
  writeToolsEnabled?: boolean;
}) {
  const { syncService } = dependencies;

  return {
    sync_run: (args: { full?: boolean }): Promise<JsonToolResult> =>
      asToolResult(() => syncService.sync({ full: args.full ?? false })),

    sync_status: (_args: Record<string, never>): Promise<JsonToolResult> =>
      asToolResult(() => ({
        ...syncService.getStatus(),
        writeToolsEnabled: dependencies.writeToolsEnabled ?? false
      }))
  };
}

export function createSyncToolDefinitions(handlers: SyncToolHandlers): ToolDefinition[] {
  return [
    {
      name: "sync_run",
      title: "ZenMoney Sync",
      description: "Synchronize the in-memory ZenMoney snapshot.",
      inputSchema: { full: z.boolean().optional() },
      handler: handlers.sync_run
    },
    {
      name: "sync_status",
      title: "ZenMoney Cache Status",
      description: "Return memory cache initialization and synchronization status.",
      inputSchema: {},
      handler: handlers.sync_status
    }
  ];
}
