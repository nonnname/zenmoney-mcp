import { z } from "zod";
import type { ZenMoneySnapshot } from "../../zenmoney/snapshot.js";
import type { JsonToolResult } from "../format.js";
import { asToolResult, assertInitialized } from "../format.js";
import type { ToolDefinition } from "../tool-registry.js";

export type TagToolHandlers = ReturnType<typeof createTagToolHandlers>;

export function createTagToolHandlers(dependencies: { snapshot: ZenMoneySnapshot }) {
  const { snapshot } = dependencies;

  return {
    tags_list: (args: { includeArchived?: boolean }): Promise<JsonToolResult> =>
      asToolResult(() => {
        assertInitialized(snapshot.getStatus().initialized);
        return snapshot.listTags({ includeArchived: args.includeArchived });
      })
  };
}

export function createTagToolDefinitions(handlers: TagToolHandlers): ToolDefinition[] {
  return [
    {
      name: "tags_list",
      title: "ZenMoney Tags",
      description: "List tags/categories from the in-memory ZenMoney snapshot.",
      inputSchema: { includeArchived: z.boolean().optional() },
      handler: handlers.tags_list
    }
  ];
}
