import { z } from "zod";
import type { JsonToolResult } from "../format.js";
import { errorResult } from "../format.js";
import type { ToolDefinition } from "../tool-registry.js";
import type { ZenMoneyWriteServiceLike } from "../write-tools.js";
import {
  asWriteToolResult,
  type DeleteArgs,
  formatValidationError,
  idExpectedSchema,
  type UpdateArgs,
  updateSchema
} from "./write-common.js";

const createTagInputSchema = z
  .object({
    title: z.string().trim().min(1, "title must not be empty"),
    parent: z.string().nullable().optional(),
    icon: z.string().nullable().optional(),
    color: z.string().nullable().optional(),
    picture: z.string().nullable().optional(),
    budgetIncome: z.boolean().optional(),
    budgetOutcome: z.boolean().optional(),
    required: z.boolean().nullable().optional(),
    showIncome: z.boolean().optional(),
    showOutcome: z.boolean().optional()
  })
  .strict();

export type WriteTagToolHandlers = ReturnType<typeof createWriteTagToolHandlers>;

export function createWriteTagToolHandlers(writeService: ZenMoneyWriteServiceLike) {
  return {
    tags_create: (args: Record<string, unknown>): Promise<JsonToolResult> => {
      const parsed = createTagInputSchema.safeParse(args);
      if (!parsed.success) {
        return Promise.resolve(errorResult(formatValidationError(parsed.error)));
      }

      return asWriteToolResult(() => writeService.createTag(parsed.data));
    },

    tags_update: (args: UpdateArgs): Promise<JsonToolResult> =>
      asWriteToolResult(() => writeService.updateTag(args)),

    tags_delete: (args: DeleteArgs): Promise<JsonToolResult> =>
      asWriteToolResult(() => writeService.deleteTag(args))
  };
}

export function createWriteTagToolDefinitions(
  handlers: WriteTagToolHandlers
): ToolDefinition[] {
  return [
    {
      name: "tags_create",
      title: "ZenMoney Create Tag",
      description: "Create a tag/category.",
      inputSchema: createTagInputSchema,
      handler: handlers.tags_create
    },
    {
      name: "tags_update",
      title: "ZenMoney Update Tag",
      description: "Update a tag/category after expectedChanged validation.",
      inputSchema: updateSchema,
      handler: handlers.tags_update
    },
    {
      name: "tags_delete",
      title: "ZenMoney Delete Tag",
      description: "Delete a tag/category when no cached references block deletion.",
      inputSchema: idExpectedSchema,
      handler: handlers.tags_delete
    }
  ];
}
