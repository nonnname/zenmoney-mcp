import { z } from "zod";
import type { JsonToolResult } from "./format.js";
import { errorResult, jsonResult, safeErrorMessage } from "./format.js";

type ToolRegistrar = {
  registerTool(
    name: string,
    config: Record<string, unknown>,
    callback: (...args: any[]) => unknown
  ): unknown;
};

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

const expectedChangedSchema = z.number().int().nonnegative();
const patchSchema = z.record(z.unknown());
const rawEntitySchema = z.record(z.unknown());
const idExpectedSchema = {
  id: z.string(),
  expectedChanged: expectedChangedSchema
};
const updateSchema = {
  ...idExpectedSchema,
  patch: patchSchema
};
const expenseSchema = {
  accountId: z.string(),
  amount: z.number().positive(),
  date: z.string(),
  tagIds: z.array(z.string()).nullable().optional(),
  merchantId: z.string().nullable().optional(),
  payee: z.string().nullable().optional(),
  comment: z.string().nullable().optional()
};
const transferSchema = {
  fromAccountId: z.string(),
  toAccountId: z.string(),
  outcomeAmount: z.number().positive(),
  incomeAmount: z.number().positive().optional(),
  date: z.string(),
  comment: z.string().nullable().optional()
};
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

export function createZenMoneyWriteToolHandlers(writeService: ZenMoneyWriteServiceLike) {
  return {
    zenmoney_create_transaction: (args: Record<string, unknown>): Promise<JsonToolResult> =>
      asWriteToolResult(() => writeService.createTransaction(args)),

    zenmoney_update_transaction: (args: {
      id: string;
      expectedChanged: number;
      patch: Record<string, unknown>;
    }): Promise<JsonToolResult> =>
      asWriteToolResult(() => writeService.updateTransaction(args)),

    zenmoney_delete_transaction: (args: {
      id: string;
      expectedChanged: number;
    }): Promise<JsonToolResult> =>
      asWriteToolResult(() => writeService.deleteTransaction(args)),

    zenmoney_create_expense: (args: Record<string, unknown>): Promise<JsonToolResult> =>
      asWriteToolResult(() => writeService.createExpense(args)),

    zenmoney_create_income: (args: Record<string, unknown>): Promise<JsonToolResult> =>
      asWriteToolResult(() => writeService.createIncome(args)),

    zenmoney_create_transfer: (args: Record<string, unknown>): Promise<JsonToolResult> =>
      asWriteToolResult(() => writeService.createTransfer(args)),

    zenmoney_create_account: (args: Record<string, unknown>): Promise<JsonToolResult> =>
      asWriteToolResult(() => writeService.createAccount(args)),

    zenmoney_update_account: (args: {
      id: string;
      expectedChanged: number;
      patch: Record<string, unknown>;
    }): Promise<JsonToolResult> => asWriteToolResult(() => writeService.updateAccount(args)),

    zenmoney_delete_account: (args: {
      id: string;
      expectedChanged: number;
    }): Promise<JsonToolResult> => asWriteToolResult(() => writeService.deleteAccount(args)),

    zenmoney_create_tag: (args: Record<string, unknown>): Promise<JsonToolResult> => {
      const parsed = createTagInputSchema.safeParse(args);
      if (!parsed.success) {
        return Promise.resolve(errorResult(formatValidationError(parsed.error)));
      }

      return asWriteToolResult(() => writeService.createTag(parsed.data));
    },

    zenmoney_update_tag: (args: {
      id: string;
      expectedChanged: number;
      patch: Record<string, unknown>;
    }): Promise<JsonToolResult> => asWriteToolResult(() => writeService.updateTag(args)),

    zenmoney_delete_tag: (args: {
      id: string;
      expectedChanged: number;
    }): Promise<JsonToolResult> => asWriteToolResult(() => writeService.deleteTag(args)),

    zenmoney_create_merchant: (args: Record<string, unknown>): Promise<JsonToolResult> =>
      asWriteToolResult(() => writeService.createMerchant(args)),

    zenmoney_update_merchant: (args: {
      id: string;
      expectedChanged: number;
      patch: Record<string, unknown>;
    }): Promise<JsonToolResult> => asWriteToolResult(() => writeService.updateMerchant(args)),

    zenmoney_delete_merchant: (args: {
      id: string;
      expectedChanged: number;
    }): Promise<JsonToolResult> => asWriteToolResult(() => writeService.deleteMerchant(args)),

    zenmoney_create_reminder: (args: Record<string, unknown>): Promise<JsonToolResult> =>
      asWriteToolResult(() => writeService.createReminder(args)),

    zenmoney_update_reminder: (args: {
      id: string;
      expectedChanged: number;
      patch: Record<string, unknown>;
    }): Promise<JsonToolResult> => asWriteToolResult(() => writeService.updateReminder(args)),

    zenmoney_delete_reminder: (args: {
      id: string;
      expectedChanged: number;
    }): Promise<JsonToolResult> => asWriteToolResult(() => writeService.deleteReminder(args)),

    zenmoney_create_reminder_marker: (args: Record<string, unknown>): Promise<JsonToolResult> =>
      asWriteToolResult(() => writeService.createReminderMarker(args)),

    zenmoney_update_reminder_marker: (args: {
      id: string;
      expectedChanged: number;
      patch: Record<string, unknown>;
    }): Promise<JsonToolResult> =>
      asWriteToolResult(() => writeService.updateReminderMarker(args)),

    zenmoney_delete_reminder_marker: (args: {
      id: string;
      expectedChanged: number;
    }): Promise<JsonToolResult> =>
      asWriteToolResult(() => writeService.deleteReminderMarker(args))
  };
}

export function registerZenMoneyWriteTools(
  server: ToolRegistrar,
  handlers: ZenMoneyWriteToolHandlers
): void {
  registerWriteTool(
    server,
    "zenmoney_create_transaction",
    "ZenMoney Create Transaction",
    "Create a raw ZenMoney transaction.",
    rawEntitySchema,
    handlers.zenmoney_create_transaction
  );
  registerWriteTool(
    server,
    "zenmoney_update_transaction",
    "ZenMoney Update Transaction",
    "Update a transaction after expectedChanged validation.",
    updateSchema,
    handlers.zenmoney_update_transaction
  );
  registerWriteTool(
    server,
    "zenmoney_delete_transaction",
    "ZenMoney Delete Transaction",
    "Soft-delete a transaction after expectedChanged validation.",
    idExpectedSchema,
    handlers.zenmoney_delete_transaction
  );
  registerWriteTool(
    server,
    "zenmoney_create_expense",
    "ZenMoney Create Expense",
    "Create an expense transaction.",
    expenseSchema,
    handlers.zenmoney_create_expense
  );
  registerWriteTool(
    server,
    "zenmoney_create_income",
    "ZenMoney Create Income",
    "Create an income transaction.",
    expenseSchema,
    handlers.zenmoney_create_income
  );
  registerWriteTool(
    server,
    "zenmoney_create_transfer",
    "ZenMoney Create Transfer",
    "Create a transfer transaction.",
    transferSchema,
    handlers.zenmoney_create_transfer
  );
  registerWriteTool(
    server,
    "zenmoney_create_account",
    "ZenMoney Create Account",
    "Create an account.",
    rawEntitySchema,
    handlers.zenmoney_create_account
  );
  registerWriteTool(
    server,
    "zenmoney_update_account",
    "ZenMoney Update Account",
    "Update an account after expectedChanged validation.",
    updateSchema,
    handlers.zenmoney_update_account
  );
  registerWriteTool(
    server,
    "zenmoney_delete_account",
    "ZenMoney Delete Account",
    "Delete an account when no cached references block deletion.",
    idExpectedSchema,
    handlers.zenmoney_delete_account
  );
  registerWriteTool(
    server,
    "zenmoney_create_tag",
    "ZenMoney Create Tag",
    "Create a tag/category.",
    createTagInputSchema,
    handlers.zenmoney_create_tag
  );
  registerWriteTool(
    server,
    "zenmoney_update_tag",
    "ZenMoney Update Tag",
    "Update a tag/category after expectedChanged validation.",
    updateSchema,
    handlers.zenmoney_update_tag
  );
  registerWriteTool(
    server,
    "zenmoney_delete_tag",
    "ZenMoney Delete Tag",
    "Delete a tag/category when no cached references block deletion.",
    idExpectedSchema,
    handlers.zenmoney_delete_tag
  );
  registerWriteTool(
    server,
    "zenmoney_create_merchant",
    "ZenMoney Create Merchant",
    "Create a merchant.",
    rawEntitySchema,
    handlers.zenmoney_create_merchant
  );
  registerWriteTool(
    server,
    "zenmoney_update_merchant",
    "ZenMoney Update Merchant",
    "Update a merchant after expectedChanged validation.",
    updateSchema,
    handlers.zenmoney_update_merchant
  );
  registerWriteTool(
    server,
    "zenmoney_delete_merchant",
    "ZenMoney Delete Merchant",
    "Delete a merchant when no cached references block deletion.",
    idExpectedSchema,
    handlers.zenmoney_delete_merchant
  );
  registerWriteTool(
    server,
    "zenmoney_create_reminder",
    "ZenMoney Create Reminder",
    "Create a reminder.",
    rawEntitySchema,
    handlers.zenmoney_create_reminder
  );
  registerWriteTool(
    server,
    "zenmoney_update_reminder",
    "ZenMoney Update Reminder",
    "Update a reminder after expectedChanged validation.",
    updateSchema,
    handlers.zenmoney_update_reminder
  );
  registerWriteTool(
    server,
    "zenmoney_delete_reminder",
    "ZenMoney Delete Reminder",
    "Delete a reminder after expectedChanged validation.",
    idExpectedSchema,
    handlers.zenmoney_delete_reminder
  );
  registerWriteTool(
    server,
    "zenmoney_create_reminder_marker",
    "ZenMoney Create Reminder Marker",
    "Create a reminder marker.",
    rawEntitySchema,
    handlers.zenmoney_create_reminder_marker
  );
  registerWriteTool(
    server,
    "zenmoney_update_reminder_marker",
    "ZenMoney Update Reminder Marker",
    "Update a reminder marker after expectedChanged validation.",
    updateSchema,
    handlers.zenmoney_update_reminder_marker
  );
  registerWriteTool(
    server,
    "zenmoney_delete_reminder_marker",
    "ZenMoney Delete Reminder Marker",
    "Semantically delete a reminder marker after expectedChanged validation.",
    idExpectedSchema,
    handlers.zenmoney_delete_reminder_marker
  );
}

async function asWriteToolResult(work: () => Promise<unknown>): Promise<JsonToolResult> {
  try {
    const result = await work();
    if (
      typeof result === "object" &&
      result !== null &&
      "status" in result &&
      (result as { status?: unknown }).status === "conflict"
    ) {
      return {
        ...jsonResult(result),
        isError: true
      };
    }

    return jsonResult(result);
  } catch (error) {
    return errorResult(safeErrorMessage(error));
  }
}

function registerWriteTool(
  server: ToolRegistrar,
  name: string,
  title: string,
  description: string,
  inputSchema: Record<string, unknown> | z.ZodType,
  handler: (...args: any[]) => unknown
): void {
  server.registerTool(
    name,
    {
      title,
      description,
      inputSchema
    },
    handler
  );
}

function formatValidationError(error: z.ZodError): string {
  return error.issues
    .map((issue) => {
      const path = issue.path.join(".");
      return path ? `${path}: ${issue.message}` : issue.message;
    })
    .join("; ");
}
