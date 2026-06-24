import { z } from "zod";
import type { ZenMoneySnapshot } from "../../zenmoney/snapshot.js";
import type { JsonToolResult } from "../format.js";
import { asToolResult, assertInitialized } from "../format.js";
import type { ToolDefinition } from "../tool-registry.js";

export type AccountToolHandlers = ReturnType<typeof createAccountToolHandlers>;

export function createAccountToolHandlers(dependencies: { snapshot: ZenMoneySnapshot }) {
  const { snapshot } = dependencies;

  return {
    accounts_list: (args: { includeArchived?: boolean }): Promise<JsonToolResult> =>
      asToolResult(() => {
        assertInitialized(snapshot.getStatus().initialized);
        return snapshot.listAccounts({ includeArchived: args.includeArchived });
      })
  };
}

export function createAccountToolDefinitions(
  handlers: AccountToolHandlers
): ToolDefinition[] {
  return [
    {
      name: "accounts_list",
      title: "ZenMoney Accounts",
      description: "List accounts from the in-memory ZenMoney snapshot.",
      inputSchema: { includeArchived: z.boolean().optional() },
      handler: handlers.accounts_list
    }
  ];
}
