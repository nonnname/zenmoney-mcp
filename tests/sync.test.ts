import { describe, expect, it, vi } from "vitest";
import { ZenMoneyApiError } from "../src/zenmoney/client.js";
import { ZenMoneySnapshot } from "../src/zenmoney/snapshot.js";
import { ZenMoneySyncService } from "../src/zenmoney/sync.js";
import type { ZenMoneyDiff } from "../src/zenmoney/types.js";

describe("ZenMoneySyncService", () => {
  it("uses serverTimestamp 0 for manual full sync", async () => {
    const diff = vi.fn().mockResolvedValue({
      serverTimestamp: 100,
      transaction: [{ id: "tx-1", date: "2026-06-01", deleted: false }]
    });
    const service = createService(diff);

    const status = await service.sync({ full: true });

    expect(diff).toHaveBeenCalledWith({
      currentClientTimestamp: 17600000,
      serverTimestamp: 0
    });
    expect(status.initialized).toBe(true);
    expect(status.counts.transactions).toBe(1);
  });

  it("uses the stored server timestamp for incremental sync", async () => {
    const diff = vi
      .fn()
      .mockResolvedValueOnce({ serverTimestamp: 100 })
      .mockResolvedValueOnce({ serverTimestamp: 101 });
    const service = createService(diff);

    await service.sync({ full: true });
    await service.sync();

    expect(diff.mock.calls[1]?.[0]).toMatchObject({
      currentClientTimestamp: 17600000,
      serverTimestamp: 100
    });
  });

  it("startup sync runs a full sync when enabled", async () => {
    const diff = vi.fn().mockResolvedValue({ serverTimestamp: 100 });
    const service = createService(diff, { syncOnStart: true });

    const status = await service.syncOnStart();

    expect(status.initialized).toBe(true);
    expect(diff).toHaveBeenCalledWith({
      currentClientTimestamp: 17600000,
      serverTimestamp: 0
    });
  });

  it("startup sync can be disabled", async () => {
    const diff = vi.fn();
    const service = createService(diff, { syncOnStart: false });

    const status = await service.syncOnStart();

    expect(status.initialized).toBe(false);
    expect(diff).not.toHaveBeenCalled();
  });

  it("serializes manual sync through the operation queue", async () => {
    const events: string[] = [];
    const queue = {
      run: vi.fn(async (operation: () => Promise<unknown>) => {
        events.push("queued");
        return operation();
      })
    };
    const snapshot = createSnapshot();
    const client = {
      diff: vi.fn(async () => {
        events.push("diff");
        return { serverTimestamp: 1 };
      })
    };
    const service = new ZenMoneySyncService({
      client,
      snapshot,
      syncOnStart: false,
      operationQueue: queue
    });

    await service.sync();

    expect(events).toEqual(["queued", "diff"]);
    expect(queue.run).toHaveBeenCalledTimes(1);
  });

  it("startup sync records sanitized failures without throwing", async () => {
    const diff = vi
      .fn()
      .mockRejectedValue(new ZenMoneyApiError("ZENMONEY_ACCESS_TOKEN is not set"));
    const service = createService(diff, { syncOnStart: true });

    const status = await service.syncOnStart();

    expect(status.initialized).toBe(false);
    expect(status.lastSyncError).toBe("ZENMONEY_ACCESS_TOKEN is not set");
  });

  it("manual sync records and rethrows sanitized failures", async () => {
    const diff = vi
      .fn()
      .mockRejectedValue(new Error("raw network failure with token secret"));
    const service = createService(diff);

    await expect(service.sync()).rejects.toThrow("ZenMoney API request failed");
    expect(service.getStatus().lastSyncError).toBe("ZenMoney API request failed");
  });
});

function createService(
  diff: (request: Partial<ZenMoneyDiff> & { serverTimestamp: number }) => Promise<ZenMoneyDiff>,
  options: { syncOnStart?: boolean } = {}
) {
  const snapshot = createSnapshot();

  return new ZenMoneySyncService({
    client: { diff },
    snapshot,
    syncOnStart: options.syncOnStart ?? true,
    now: () => new Date(17600000 * 1000)
  });
}

function createSnapshot() {
  const snapshot = new ZenMoneySnapshot({
    defaultResultLimit: 100,
    maxResultLimit: 500
  });

  return snapshot;
}
