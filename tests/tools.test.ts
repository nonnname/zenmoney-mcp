import { describe, expect, it, vi } from "vitest";
import { ZenMoneyApiError } from "../src/zenmoney/client.js";
import { ZenMoneySnapshot } from "../src/zenmoney/snapshot.js";
import {
  createZenMoneyToolHandlers,
  registerZenMoneyTools
} from "../src/mcp/tools.js";

describe("ZenMoney tool handlers", () => {
  it("sync returns sync status as JSON", async () => {
    const snapshot = createInitializedSnapshot();
    const syncService = {
      sync: vi.fn().mockResolvedValue(snapshot.getStatus()),
      getStatus: () => snapshot.getStatus()
    };
    const handlers = createZenMoneyToolHandlers({
      syncService,
      snapshot,
      suggest: vi.fn()
    });

    const result = await handlers.zenmoney_sync({ full: true });

    expect(syncService.sync).toHaveBeenCalledWith({ full: true });
    expect(result.isError).toBeUndefined();
    expect(readJson(result)).toMatchObject({
      initialized: true,
      counts: { accounts: 1, transactions: 1 }
    });
  });

  it("cache status works before sync", async () => {
    const snapshot = createSnapshot();
    const handlers = createZenMoneyToolHandlers({
      syncService: { sync: vi.fn(), getStatus: () => snapshot.getStatus() },
      snapshot,
      suggest: vi.fn()
    });

    const result = await handlers.zenmoney_cache_status({});

    expect(readJson(result)).toMatchObject({ initialized: false });
  });

  it("cache status includes write tool capability", async () => {
    const snapshot = createSnapshot();
    const handlers = createZenMoneyToolHandlers({
      syncService: { sync: vi.fn(), getStatus: () => snapshot.getStatus() },
      snapshot,
      suggest: vi.fn(),
      writeToolsEnabled: true
    });

    const result = await handlers.zenmoney_cache_status({});

    expect(readJson(result)).toMatchObject({
      initialized: false,
      writeToolsEnabled: true
    });
  });

  it("returns data from initialized memory snapshot", async () => {
    const snapshot = createInitializedSnapshot();
    const handlers = createZenMoneyToolHandlers({
      syncService: { sync: vi.fn(), getStatus: () => snapshot.getStatus() },
      snapshot,
      suggest: vi.fn()
    });

    expect(readJson(await handlers.zenmoney_list_accounts({}))).toMatchObject([
      { id: "account-1", title: "Cash" }
    ]);
    expect(readJson(await handlers.zenmoney_list_transactions({ limit: 10 }))).toMatchObject([
      { id: "tx-1" }
    ]);
    expect(readJson(await handlers.zenmoney_get_transaction({ id: "tx-1" }))).toMatchObject({
      id: "tx-1"
    });
    expect(readJson(await handlers.zenmoney_list_tags({}))).toMatchObject([{ id: "tag-1" }]);
    expect(readJson(await handlers.zenmoney_list_merchants({}))).toMatchObject([
      { id: "merchant-1" }
    ]);
    expect(readJson(await handlers.zenmoney_list_budgets({ month: "2026-06" }))).toMatchObject([
      { tag: "tag-1" }
    ]);
  });

  it("returns an MCP error when data tools are called before sync", async () => {
    const snapshot = createSnapshot();
    const handlers = createZenMoneyToolHandlers({
      syncService: { sync: vi.fn(), getStatus: () => snapshot.getStatus() },
      snapshot,
      suggest: vi.fn()
    });

    const result = await handlers.zenmoney_list_transactions({});

    expect(result.isError).toBe(true);
    expect(result.content[0]?.text).toBe("ZenMoney cache is not initialized; run zenmoney_sync");
  });

  it("suggest does not require initialized cache", async () => {
    const suggest = vi.fn().mockResolvedValue({ payee: "МакДональдс" });
    const snapshot = createSnapshot();
    const handlers = createZenMoneyToolHandlers({
      syncService: { sync: vi.fn(), getStatus: () => snapshot.getStatus() },
      snapshot,
      suggest
    });

    const result = await handlers.zenmoney_suggest_transaction({ payee: "McDonalds" });

    expect(suggest).toHaveBeenCalledWith({ payee: "McDonalds" });
    expect(readJson(result)).toEqual({ payee: "МакДональдс" });
  });

  it("sanitizes API failures", async () => {
    const snapshot = createSnapshot();
    const handlers = createZenMoneyToolHandlers({
      syncService: {
        sync: vi.fn().mockRejectedValue(new ZenMoneyApiError("ZenMoney API request failed")),
        getStatus: () => snapshot.getStatus()
      },
      snapshot,
      suggest: vi.fn()
    });

    const result = await handlers.zenmoney_sync({});

    expect(result.isError).toBe(true);
    expect(result.content[0]?.text).toBe("ZenMoney API request failed");
  });

  it("registers all tools", () => {
    const server = { registerTool: vi.fn() };
    const handlers = createZenMoneyToolHandlers({
      syncService: { sync: vi.fn(), getStatus: () => createSnapshot().getStatus() },
      snapshot: createSnapshot(),
      suggest: vi.fn()
    });

    registerZenMoneyTools(server, handlers);

    expect(server.registerTool.mock.calls.map((call) => call[0])).toEqual([
      "zenmoney_sync",
      "zenmoney_cache_status",
      "zenmoney_list_accounts",
      "zenmoney_list_transactions",
      "zenmoney_get_transaction",
      "zenmoney_list_tags",
      "zenmoney_list_merchants",
      "zenmoney_list_budgets",
      "zenmoney_suggest_transaction"
    ]);
  });
});

function createSnapshot() {
  return new ZenMoneySnapshot({ defaultResultLimit: 100, maxResultLimit: 500 });
}

function createInitializedSnapshot() {
  const snapshot = createSnapshot();
  snapshot.mergeDiff({
    serverTimestamp: 10,
    account: [{ id: "account-1", title: "Cash", archive: false }],
    tag: [{ id: "tag-1", title: "Food" }],
    merchant: [{ id: "merchant-1", title: "Cafe" }],
    budget: [{ user: 1, tag: "tag-1", date: "2026-06-01", outcome: 100 }],
    transaction: [
      {
        id: "tx-1",
        date: "2026-06-01",
        incomeAccount: "account-1",
        outcomeAccount: "account-1",
        tag: ["tag-1"],
        merchant: "merchant-1",
        payee: "Cafe",
        deleted: false
      }
    ]
  });
  return snapshot;
}

function readJson(result: { content: Array<{ text?: string }> }) {
  return JSON.parse(result.content[0]?.text ?? "null") as unknown;
}
