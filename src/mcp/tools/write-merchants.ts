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

export type WriteMerchantToolHandlers = ReturnType<typeof createWriteMerchantToolHandlers>;

export function createWriteMerchantToolHandlers(writeService: ZenMoneyWriteServiceLike) {
  return {
    merchants_create: (args: Record<string, unknown>): Promise<JsonToolResult> =>
      asWriteToolResult(() => writeService.createMerchant(args)),

    merchants_update: (args: UpdateArgs): Promise<JsonToolResult> =>
      asWriteToolResult(() => writeService.updateMerchant(args)),

    merchants_delete: (args: DeleteArgs): Promise<JsonToolResult> =>
      asWriteToolResult(() => writeService.deleteMerchant(args))
  };
}

export function createWriteMerchantToolDefinitions(
  handlers: WriteMerchantToolHandlers
): ToolDefinition[] {
  return [
    {
      name: "merchants_create",
      title: "ZenMoney Create Merchant",
      description: "Create a merchant.",
      inputSchema: rawEntitySchema,
      handler: handlers.merchants_create
    },
    {
      name: "merchants_update",
      title: "ZenMoney Update Merchant",
      description: "Update a merchant after expectedChanged validation.",
      inputSchema: updateSchema,
      handler: handlers.merchants_update
    },
    {
      name: "merchants_delete",
      title: "ZenMoney Delete Merchant",
      description: "Delete a merchant when no cached references block deletion.",
      inputSchema: idExpectedSchema,
      handler: handlers.merchants_delete
    }
  ];
}
