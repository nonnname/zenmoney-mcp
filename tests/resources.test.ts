import { describe, expect, it, vi } from "vitest";
import {
  createZenMoneyResourceHandlers,
  registerZenMoneyResources
} from "../src/mcp/resources.js";
import { ZenMoneySnapshot } from "../src/zenmoney/snapshot.js";

describe("ZenMoney resources", () => {
  it("returns status and schema resources as JSON", async () => {
    const snapshot = createInitializedSnapshot();
    const handlers = createZenMoneyResourceHandlers({ snapshot });

    expect(readJson(await handlers.status("zenmoney://status"))).toMatchObject({
      initialized: true
    });
    expect(readJson(await handlers.schema("zenmoney://schema/transaction", "transaction"))).toMatchObject({
      name: "transaction"
    });
    expect(readJson(await handlers.schema("zenmoney://schema/budget", "budget"))).toMatchObject({
      name: "budget",
      identity: ["user", "date", "tag"],
      note: expect.stringContaining("Budget records do not have an id")
    });
  });

  it("returns data resources from the memory snapshot", async () => {
    const snapshot = createInitializedSnapshot({ defaultResultLimit: 1 });
    const handlers = createZenMoneyResourceHandlers({ snapshot });

    expect(readJson(await handlers.accounts("zenmoney://accounts"))).toMatchObject([
      { id: "account-1" }
    ]);
    expect(readJson(await handlers.transactions("zenmoney://transactions"))).toMatchObject([
      { id: "tx-2" }
    ]);
    expect(
      readJson(await handlers.transactionById("zenmoney://transactions/tx-1", "tx-1"))
    ).toMatchObject({ id: "tx-1" });
    expect(readJson(await handlers.tags("zenmoney://tags"))).toMatchObject([{ id: "tag-1" }]);
    expect(readJson(await handlers.merchants("zenmoney://merchants"))).toMatchObject([
      { id: "merchant-1" }
    ]);
    expect(readJson(await handlers.budgets("zenmoney://budgets"))).toMatchObject([
      { tag: "tag-1" }
    ]);
  });

  it("returns sanitized errors when data resources are read before sync", async () => {
    const handlers = createZenMoneyResourceHandlers({ snapshot: createSnapshot() });

    const result = await handlers.transactions("zenmoney://transactions");

    expect(result.contents[0]?.mimeType).toBe("text/plain");
    expect(result.contents[0]?.text).toBe("ZenMoney cache is not initialized; run zenmoney_sync");
  });

  it("registers static and templated resources", () => {
    const server = { registerResource: vi.fn() };
    const handlers = createZenMoneyResourceHandlers({ snapshot: createSnapshot() });

    registerZenMoneyResources(server, handlers);

    expect(server.registerResource.mock.calls.map((call) => call[0])).toEqual([
      "zenmoney_status",
      "zenmoney_schema_account",
      "zenmoney_schema_transaction",
      "zenmoney_schema_tag",
      "zenmoney_schema_merchant",
      "zenmoney_schema_budget",
      "zenmoney_accounts",
      "zenmoney_transactions",
      "zenmoney_transaction_by_id",
      "zenmoney_tags",
      "zenmoney_merchants",
      "zenmoney_budgets"
    ]);
  });
});

function createSnapshot(options = {}) {
  return new ZenMoneySnapshot({
    defaultResultLimit: 100,
    maxResultLimit: 500,
    ...options
  });
}

function createInitializedSnapshot(options = {}) {
  const snapshot = createSnapshot(options);
  snapshot.mergeDiff({
    serverTimestamp: 10,
    account: [{ id: "account-1", title: "Cash", archive: false }],
    tag: [{ id: "tag-1", title: "Food" }],
    merchant: [{ id: "merchant-1", title: "Cafe" }],
    budget: [{ user: 1, tag: "tag-1", date: "2026-06-01", outcome: 100 }],
    transaction: [
      { id: "tx-1", date: "2026-06-01", deleted: false },
      { id: "tx-2", date: "2026-06-02", deleted: false }
    ]
  });
  return snapshot;
}

function readJson(result: { contents: Array<{ text?: string }> }) {
  return JSON.parse(result.contents[0]?.text ?? "null") as unknown;
}
