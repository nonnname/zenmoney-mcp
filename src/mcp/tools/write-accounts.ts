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

export type WriteAccountToolHandlers = ReturnType<typeof createWriteAccountToolHandlers>;

export function createWriteAccountToolHandlers(writeService: ZenMoneyWriteServiceLike) {
  return {
    accounts_create: (args: Record<string, unknown>): Promise<JsonToolResult> =>
      asWriteToolResult(() => writeService.createAccount(args)),

    accounts_update: (args: UpdateArgs): Promise<JsonToolResult> =>
      asWriteToolResult(() => writeService.updateAccount(args)),

    accounts_delete: (args: DeleteArgs): Promise<JsonToolResult> =>
      asWriteToolResult(() => writeService.deleteAccount(args))
  };
}

export function createWriteAccountToolDefinitions(
  handlers: WriteAccountToolHandlers
): ToolDefinition[] {
  return [
    {
      name: "accounts_create",
      title: "ZenMoney Create Account",
      description: "Create an account.",
      inputSchema: rawEntitySchema,
      handler: handlers.accounts_create
    },
    {
      name: "accounts_update",
      title: "ZenMoney Update Account",
      description: "Update an account after expectedChanged validation.",
      inputSchema: updateSchema,
      handler: handlers.accounts_update
    },
    {
      name: "accounts_delete",
      title: "ZenMoney Delete Account",
      description: "Delete an account when no cached references block deletion.",
      inputSchema: idExpectedSchema,
      handler: handlers.accounts_delete
    }
  ];
}
