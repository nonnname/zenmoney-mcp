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

export type WriteReminderToolHandlers = ReturnType<typeof createWriteReminderToolHandlers>;

export function createWriteReminderToolHandlers(writeService: ZenMoneyWriteServiceLike) {
  return {
    reminders_create: (args: Record<string, unknown>): Promise<JsonToolResult> =>
      asWriteToolResult(() => writeService.createReminder(args)),

    reminders_update: (args: UpdateArgs): Promise<JsonToolResult> =>
      asWriteToolResult(() => writeService.updateReminder(args)),

    reminders_delete: (args: DeleteArgs): Promise<JsonToolResult> =>
      asWriteToolResult(() => writeService.deleteReminder(args))
  };
}

export function createWriteReminderToolDefinitions(
  handlers: WriteReminderToolHandlers
): ToolDefinition[] {
  return [
    {
      name: "reminders_create",
      title: "ZenMoney Create Reminder",
      description: "Create a reminder.",
      inputSchema: rawEntitySchema,
      handler: handlers.reminders_create
    },
    {
      name: "reminders_update",
      title: "ZenMoney Update Reminder",
      description: "Update a reminder after expectedChanged validation.",
      inputSchema: updateSchema,
      handler: handlers.reminders_update
    },
    {
      name: "reminders_delete",
      title: "ZenMoney Delete Reminder",
      description: "Delete a reminder after expectedChanged validation.",
      inputSchema: idExpectedSchema,
      handler: handlers.reminders_delete
    }
  ];
}
