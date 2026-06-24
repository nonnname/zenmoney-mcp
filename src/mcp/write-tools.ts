import {
  createWriteAccountToolDefinitions,
  createWriteAccountToolHandlers
} from "./tools/write-accounts.js";
import {
  createWriteMerchantToolDefinitions,
  createWriteMerchantToolHandlers
} from "./tools/write-merchants.js";
import {
  createWriteReminderMarkerToolDefinitions,
  createWriteReminderMarkerToolHandlers
} from "./tools/write-reminder-markers.js";
import {
  createWriteReminderToolDefinitions,
  createWriteReminderToolHandlers
} from "./tools/write-reminders.js";
import {
  createWriteTagToolDefinitions,
  createWriteTagToolHandlers
} from "./tools/write-tags.js";
import {
  createWriteTransactionToolDefinitions,
  createWriteTransactionToolHandlers
} from "./tools/write-transactions.js";
import type { ToolRegistrar } from "./tool-registry.js";
import { registerToolDefinitions } from "./tool-registry.js";

export type ZenMoneyWriteServiceLike = {
  createTransaction(args: Record<string, unknown>): Promise<unknown>;
  updateTransaction(args: {
    id: string;
    expectedChanged: number;
    patch: Record<string, unknown>;
  }): Promise<unknown>;
  deleteTransaction(args: { id: string; expectedChanged: number }): Promise<unknown>;
  createExpense(args: Record<string, unknown>): Promise<unknown>;
  createIncome(args: Record<string, unknown>): Promise<unknown>;
  createTransfer(args: Record<string, unknown>): Promise<unknown>;
  createAccount(args: Record<string, unknown>): Promise<unknown>;
  updateAccount(args: {
    id: string;
    expectedChanged: number;
    patch: Record<string, unknown>;
  }): Promise<unknown>;
  deleteAccount(args: { id: string; expectedChanged: number }): Promise<unknown>;
  createTag(args: Record<string, unknown>): Promise<unknown>;
  updateTag(args: {
    id: string;
    expectedChanged: number;
    patch: Record<string, unknown>;
  }): Promise<unknown>;
  deleteTag(args: { id: string; expectedChanged: number }): Promise<unknown>;
  createMerchant(args: Record<string, unknown>): Promise<unknown>;
  updateMerchant(args: {
    id: string;
    expectedChanged: number;
    patch: Record<string, unknown>;
  }): Promise<unknown>;
  deleteMerchant(args: { id: string; expectedChanged: number }): Promise<unknown>;
  createReminder(args: Record<string, unknown>): Promise<unknown>;
  updateReminder(args: {
    id: string;
    expectedChanged: number;
    patch: Record<string, unknown>;
  }): Promise<unknown>;
  deleteReminder(args: { id: string; expectedChanged: number }): Promise<unknown>;
  createReminderMarker(args: Record<string, unknown>): Promise<unknown>;
  updateReminderMarker(args: {
    id: string;
    expectedChanged: number;
    patch: Record<string, unknown>;
  }): Promise<unknown>;
  deleteReminderMarker(args: { id: string; expectedChanged: number }): Promise<unknown>;
};

export type ZenMoneyWriteToolHandlers = ReturnType<typeof createZenMoneyWriteToolHandlers>;

export function createZenMoneyWriteToolHandlers(writeService: ZenMoneyWriteServiceLike) {
  return {
    ...createWriteAccountToolHandlers(writeService),
    ...createWriteTransactionToolHandlers(writeService),
    ...createWriteTagToolHandlers(writeService),
    ...createWriteMerchantToolHandlers(writeService),
    ...createWriteReminderToolHandlers(writeService),
    ...createWriteReminderMarkerToolHandlers(writeService)
  };
}

export function registerZenMoneyWriteTools(
  server: ToolRegistrar,
  handlers: ZenMoneyWriteToolHandlers
): void {
  registerToolDefinitions(server, [
    ...createWriteAccountToolDefinitions(handlers),
    ...createWriteTransactionToolDefinitions(handlers),
    ...createWriteTagToolDefinitions(handlers),
    ...createWriteMerchantToolDefinitions(handlers),
    ...createWriteReminderToolDefinitions(handlers),
    ...createWriteReminderMarkerToolDefinitions(handlers)
  ]);
}
