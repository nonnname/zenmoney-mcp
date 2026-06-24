import { describe, expect, it, vi } from "vitest";
import {
  createZenMoneyWriteToolHandlers,
  registerZenMoneyWriteTools
} from "../src/mcp/write-tools.js";

describe("ZenMoney write MCP tools", () => {
  it("delegates create transaction to the write service", async () => {
    const writeService = {
      createTransaction: vi.fn().mockResolvedValue({
        status: "applied",
        entity: "transaction",
        id: "tx-1",
        operation: "create",
        serverTimestampBefore: 10,
        serverTimestampAfter: 11,
        sentChanged: 100,
        snapshotChanged: 100
      })
    };
    const handlers = createZenMoneyWriteToolHandlers(writeService as any);

    const result = await handlers.transactions_create({
      incomeAccount: "account-1",
      outcomeAccount: "account-1",
      income: 0,
      outcome: 12.5,
      date: "2026-06-22"
    });

    expect(writeService.createTransaction).toHaveBeenCalledWith({
      incomeAccount: "account-1",
      outcomeAccount: "account-1",
      income: 0,
      outcome: 12.5,
      date: "2026-06-22"
    });
    expect(JSON.parse(result.content[0]?.text ?? "null")).toMatchObject({
      status: "applied",
      entity: "transaction"
    });
  });

  it("marks conflict write results as MCP errors", async () => {
    const writeService = {
      deleteAccount: vi.fn().mockResolvedValue({
        status: "conflict",
        code: "reference_conflict",
        entity: "account",
        id: "account-1",
        message: "Account is referenced by cached transactions."
      })
    };
    const handlers = createZenMoneyWriteToolHandlers(writeService as any);

    const result = await handlers.accounts_delete({
      id: "account-1",
      expectedChanged: 10
    });

    expect(result.isError).toBe(true);
    expect(JSON.parse(result.content[0]?.text ?? "null")).toMatchObject({
      status: "conflict",
      code: "reference_conflict"
    });
  });

  it("registers create tag with structured parameters requiring title", () => {
    const server = { registerTool: vi.fn() };
    const handlers = createZenMoneyWriteToolHandlers({} as any);

    registerZenMoneyWriteTools(server, handlers);

    const createTagConfig = server.registerTool.mock.calls.find(
      (call) => call[0] === "tags_create"
    )?.[1];

    expect(createTagConfig?.inputSchema.safeParse({}).success).toBe(false);
    expect(
      createTagConfig?.inputSchema.safeParse({
        title: "Homelab",
        budgetIncome: false,
        budgetOutcome: true,
        required: false,
        showIncome: false,
        showOutcome: true
      }).success
    ).toBe(true);
  });

  it("rejects empty create tag calls before reaching the write service", async () => {
    const writeService = {
      createTag: vi.fn()
    };
    const handlers = createZenMoneyWriteToolHandlers(writeService as any);

    const result = await handlers.tags_create({});

    expect(writeService.createTag).not.toHaveBeenCalled();
    expect(result.isError).toBe(true);
    expect(result.content[0]?.text).toContain("title");
  });

  it("rejects unknown create tag fields before reaching the write service", async () => {
    const writeService = {
      createTag: vi.fn()
    };
    const handlers = createZenMoneyWriteToolHandlers(writeService as any);

    const result = await handlers.tags_create({
      title: "Homelab",
      unexpected: true
    });

    expect(writeService.createTag).not.toHaveBeenCalled();
    expect(result.isError).toBe(true);
    expect(result.content[0]?.text).toContain("unexpected");
  });

  it("delegates sanitized create tag input to the write service", async () => {
    const writeService = {
      createTag: vi.fn().mockResolvedValue({
        status: "applied",
        entity: "tag",
        id: "tag-1",
        operation: "create",
        serverTimestampBefore: 10,
        serverTimestampAfter: 11,
        sentChanged: 100,
        snapshotChanged: 100,
        record: { id: "tag-1", title: "Homelab" }
      })
    };
    const handlers = createZenMoneyWriteToolHandlers(writeService as any);

    const result = await handlers.tags_create({
      title: "  Homelab  ",
      budgetIncome: false,
      budgetOutcome: true,
      required: false,
      showIncome: false,
      showOutcome: true
    });

    expect(writeService.createTag).toHaveBeenCalledWith({
      title: "Homelab",
      budgetIncome: false,
      budgetOutcome: true,
      required: false,
      showIncome: false,
      showOutcome: true
    });
    expect(JSON.parse(result.content[0]?.text ?? "null")).toMatchObject({
      status: "applied",
      entity: "tag",
      record: { title: "Homelab" }
    });
  });

  it("registers the complete write tool surface", () => {
    const server = { registerTool: vi.fn() };
    const handlers = createZenMoneyWriteToolHandlers({} as any);

    registerZenMoneyWriteTools(server, handlers);

    expect(server.registerTool.mock.calls.map((call) => call[0])).toEqual([
      "accounts_create",
      "accounts_update",
      "accounts_delete",
      "transactions_create",
      "transactions_create_expense",
      "transactions_create_income",
      "transactions_create_transfer",
      "transactions_update",
      "transactions_delete",
      "tags_create",
      "tags_update",
      "tags_delete",
      "merchants_create",
      "merchants_update",
      "merchants_delete",
      "reminders_create",
      "reminders_update",
      "reminders_delete",
      "reminder_markers_create",
      "reminder_markers_update",
      "reminder_markers_delete"
    ]);
  });
});
