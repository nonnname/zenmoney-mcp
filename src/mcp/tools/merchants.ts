import { z } from "zod";
import type { ZenMoneySnapshot } from "../../zenmoney/snapshot.js";
import type { JsonToolResult } from "../format.js";
import { asToolResult, assertInitialized } from "../format.js";
import type { ToolDefinition } from "../tool-registry.js";

export type MerchantToolHandlers = ReturnType<typeof createMerchantToolHandlers>;

export function createMerchantToolHandlers(dependencies: { snapshot: ZenMoneySnapshot }) {
  const { snapshot } = dependencies;

  return {
    merchants_list: (args: { query?: string; limit?: number }): Promise<JsonToolResult> =>
      asToolResult(() => {
        assertInitialized(snapshot.getStatus().initialized);
        return snapshot.listMerchants(args);
      })
  };
}

export function createMerchantToolDefinitions(
  handlers: MerchantToolHandlers
): ToolDefinition[] {
  return [
    {
      name: "merchants_list",
      title: "ZenMoney Merchants",
      description: "List merchants from the in-memory ZenMoney snapshot.",
      inputSchema: {
        query: z.string().optional(),
        limit: z.number().int().positive().optional()
      },
      handler: handlers.merchants_list
    }
  ];
}
