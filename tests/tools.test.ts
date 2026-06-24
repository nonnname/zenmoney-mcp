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

    const result = await handlers.sync_run({ full: true });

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

    const result = await handlers.sync_status({});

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

    const result = await handlers.sync_status({});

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

    expect(readJson(await handlers.accounts_list({}))).toMatchObject([
      { id: "account-1", title: "Cash" }
    ]);
    expect(readJson(await handlers.transactions_list({ limit: 10 }))).toMatchObject([
      { id: "tx-1" }
    ]);
    expect(readJson(await handlers.transactions_get({ id: "tx-1" }))).toMatchObject({
      id: "tx-1"
    });
    expect(readJson(await handlers.tags_list({}))).toMatchObject([{ id: "tag-1" }]);
    expect(readJson(await handlers.merchants_list({}))).toMatchObject([
      { id: "merchant-1" }
    ]);
    expect(readJson(await handlers.budgets_list({ month: "2026-06" }))).toMatchObject([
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

    const result = await handlers.transactions_list({});

    expect(result.isError).toBe(true);
    expect(result.content[0]?.text).toBe("ZenMoney cache is not initialized; run sync_run");
  });

  it("suggest does not require initialized cache", async () => {
    const suggest = vi.fn().mockResolvedValue({ payee: "МакДональдс" });
    const snapshot = createSnapshot();
    const handlers = createZenMoneyToolHandlers({
      syncService: { sync: vi.fn(), getStatus: () => snapshot.getStatus() },
      snapshot,
      suggest
    });

    const result = await handlers.transactions_suggest({ payee: "McDonalds" });

    expect(suggest).toHaveBeenCalledWith({ payee: "McDonalds" });
    expect(readJson(result)).toEqual({ payee: "МакДональдс" });
  });

  it("calculates category budget status with child categories by default", async () => {
    const snapshot = createBudgetStatusSnapshot();
    const handlers = createZenMoneyToolHandlers({
      syncService: { sync: vi.fn(), getStatus: () => snapshot.getStatus() },
      snapshot,
      suggest: vi.fn()
    });

    const result = await handlers.budgets_get_status({
      month: "2026-06",
      tagId: "tag-food"
    });

    expect(result.isError).toBeUndefined();
    expect(readJson(result)).toEqual({
      status: "found",
      month: "2026-06",
      userId: 1,
      tagId: "tag-food",
      tagTitle: "Food",
      includeChildren: true,
      matchedTagIds: ["tag-food", "tag-cafe", "tag-grocery"],
      budget: 500,
      spent: 175,
      remaining: 325,
      overspent: false,
      outcomeLock: true,
      budgetMode: "locked",
      transactionCount: 3
    });
  });

  it("can calculate category budget status without child categories", async () => {
    const snapshot = createBudgetStatusSnapshot();
    const handlers = createZenMoneyToolHandlers({
      syncService: { sync: vi.fn(), getStatus: () => snapshot.getStatus() },
      snapshot,
      suggest: vi.fn()
    });

    const result = await handlers.budgets_get_status({
      month: "2026-06",
      tagId: "tag-food",
      includeChildren: false
    });

    expect(readJson(result)).toMatchObject({
      status: "found",
      includeChildren: false,
      matchedTagIds: ["tag-food"],
      budget: 500,
      spent: 100,
      remaining: 400,
      transactionCount: 1
    });
  });

  it("marks unlocked budgets while still returning factual spending", async () => {
    const snapshot = createBudgetStatusSnapshot();
    const handlers = createZenMoneyToolHandlers({
      syncService: { sync: vi.fn(), getStatus: () => snapshot.getStatus() },
      snapshot,
      suggest: vi.fn()
    });

    const result = await handlers.budgets_get_status({
      month: "2026-06",
      tagId: "tag-fun"
    });

    expect(readJson(result)).toMatchObject({
      status: "found",
      tagId: "tag-fun",
      budget: 80,
      spent: 120,
      remaining: -40,
      overspent: true,
      outcomeLock: false,
      budgetMode: "unlocked",
      note: "Budget outcome is unlocked; ZenMoney may include planned operations in the app forecast."
    });
  });

  it("returns not_found when a category budget is not configured", async () => {
    const snapshot = createBudgetStatusSnapshot();
    const handlers = createZenMoneyToolHandlers({
      syncService: { sync: vi.fn(), getStatus: () => snapshot.getStatus() },
      snapshot,
      suggest: vi.fn()
    });

    const result = await handlers.budgets_get_status({
      month: "2026-06",
      tagId: "tag-missing-budget"
    });

    expect(result.isError).toBeUndefined();
    expect(readJson(result)).toMatchObject({
      status: "not_found",
      month: "2026-06",
      tagId: "tag-missing-budget",
      tagTitle: "Missing Budget",
      spent: 30,
      transactionCount: 1,
      message: "Budget is not configured for this category and month."
    });
  });

  it("returns MCP errors for invalid budget status input", async () => {
    const snapshot = createBudgetStatusSnapshot();
    const handlers = createZenMoneyToolHandlers({
      syncService: { sync: vi.fn(), getStatus: () => snapshot.getStatus() },
      snapshot,
      suggest: vi.fn()
    });

    const invalidMonth = await handlers.budgets_get_status({
      month: "2026-6",
      tagId: "tag-food"
    });
    const missingTag = await handlers.budgets_get_status({
      month: "2026-06",
      tagId: "unknown"
    });

    expect(invalidMonth.isError).toBe(true);
    expect(invalidMonth.content[0]?.text).toBe("month must be in YYYY-MM format");
    expect(missingTag.isError).toBe(true);
    expect(missingTag.content[0]?.text).toBe("Tag not found: unknown");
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

    const result = await handlers.sync_run({});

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
      "sync_run",
      "sync_status",
      "accounts_list",
      "transactions_list",
      "transactions_get",
      "transactions_suggest",
      "tags_list",
      "merchants_list",
      "budgets_list",
      "budgets_get_status"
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

function createBudgetStatusSnapshot() {
  const snapshot = createSnapshot();
  snapshot.mergeDiff({
    serverTimestamp: 10,
    user: [{ id: 1, login: "owner", currency: 840, parent: null }],
    tag: [
      { id: "tag-food", user: 1, title: "Food", parent: null },
      { id: "tag-cafe", user: 1, title: "Cafe", parent: "tag-food" },
      { id: "tag-grocery", user: 1, title: "Grocery", parent: "tag-food" },
      { id: "tag-fun", user: 1, title: "Fun", parent: null },
      { id: "tag-missing-budget", user: 1, title: "Missing Budget", parent: null }
    ],
    budget: [
      {
        changed: 100,
        user: 1,
        tag: "tag-food",
        date: "2026-06-01",
        income: 0,
        incomeLock: false,
        outcome: 500,
        outcomeLock: true
      },
      {
        changed: 101,
        user: 1,
        tag: "tag-fun",
        date: "2026-06-01",
        income: 0,
        incomeLock: false,
        outcome: 80,
        outcomeLock: false
      }
    ],
    transaction: [
      { id: "food", date: "2026-06-01", tag: ["tag-food"], outcome: 100, deleted: false },
      { id: "cafe", date: "2026-06-02", tag: ["tag-cafe"], outcome: 50, deleted: false },
      { id: "grocery", date: "2026-06-03", tag: ["tag-grocery"], outcome: 25, deleted: false },
      { id: "fun", date: "2026-06-04", tag: ["tag-fun"], outcome: 120, deleted: false },
      {
        id: "missing-budget-spend",
        date: "2026-06-05",
        tag: ["tag-missing-budget"],
        outcome: 30,
        deleted: false
      },
      { id: "deleted", date: "2026-06-06", tag: ["tag-food"], outcome: 999, deleted: true },
      { id: "wrong-month", date: "2026-07-01", tag: ["tag-food"], outcome: 999, deleted: false }
    ]
  });
  return snapshot;
}

function readJson(result: { content: Array<{ text?: string }> }) {
  return JSON.parse(result.content[0]?.text ?? "null") as unknown;
}
