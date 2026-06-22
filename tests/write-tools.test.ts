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

    const result = await handlers.zenmoney_create_transaction({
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

    const result = await handlers.zenmoney_delete_account({
      id: "account-1",
      expectedChanged: 10
    });

    expect(result.isError).toBe(true);
    expect(JSON.parse(result.content[0]?.text ?? "null")).toMatchObject({
      status: "conflict",
      code: "reference_conflict"
    });
  });

  it("registers the complete write tool surface", () => {
    const server = { registerTool: vi.fn() };
    const handlers = createZenMoneyWriteToolHandlers({} as any);

    registerZenMoneyWriteTools(server, handlers);

    expect(server.registerTool.mock.calls.map((call) => call[0])).toEqual([
      "zenmoney_create_transaction",
      "zenmoney_update_transaction",
      "zenmoney_delete_transaction",
      "zenmoney_create_expense",
      "zenmoney_create_income",
      "zenmoney_create_transfer",
      "zenmoney_create_account",
      "zenmoney_update_account",
      "zenmoney_delete_account",
      "zenmoney_create_tag",
      "zenmoney_update_tag",
      "zenmoney_delete_tag",
      "zenmoney_create_merchant",
      "zenmoney_update_merchant",
      "zenmoney_delete_merchant",
      "zenmoney_create_reminder",
      "zenmoney_update_reminder",
      "zenmoney_delete_reminder",
      "zenmoney_create_reminder_marker",
      "zenmoney_update_reminder_marker",
      "zenmoney_delete_reminder_marker"
    ]);
  });
});
