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

export type WriteReminderMarkerToolHandlers = ReturnType<
  typeof createWriteReminderMarkerToolHandlers
>;

export function createWriteReminderMarkerToolHandlers(
  writeService: ZenMoneyWriteServiceLike
) {
  return {
    reminder_markers_create: (args: Record<string, unknown>): Promise<JsonToolResult> =>
      asWriteToolResult(() => writeService.createReminderMarker(args)),

    reminder_markers_update: (args: UpdateArgs): Promise<JsonToolResult> =>
      asWriteToolResult(() => writeService.updateReminderMarker(args)),

    reminder_markers_delete: (args: DeleteArgs): Promise<JsonToolResult> =>
      asWriteToolResult(() => writeService.deleteReminderMarker(args))
  };
}

export function createWriteReminderMarkerToolDefinitions(
  handlers: WriteReminderMarkerToolHandlers
): ToolDefinition[] {
  return [
    {
      name: "reminder_markers_create",
      title: "ZenMoney Create Reminder Marker",
      description: "Create a reminder marker.",
      inputSchema: rawEntitySchema,
      handler: handlers.reminder_markers_create
    },
    {
      name: "reminder_markers_update",
      title: "ZenMoney Update Reminder Marker",
      description: "Update a reminder marker after expectedChanged validation.",
      inputSchema: updateSchema,
      handler: handlers.reminder_markers_update
    },
    {
      name: "reminder_markers_delete",
      title: "ZenMoney Delete Reminder Marker",
      description: "Semantically delete a reminder marker after expectedChanged validation.",
      inputSchema: idExpectedSchema,
      handler: handlers.reminder_markers_delete
    }
  ];
}
