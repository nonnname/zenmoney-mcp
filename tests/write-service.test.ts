import { describe, expect, it, vi } from "vitest";
import { createZenMoneyToolHandlers } from "../src/mcp/tools.js";
import { ZenMoneySnapshot } from "../src/zenmoney/snapshot.js";
import { ZenMoneyWriteService } from "../src/zenmoney/write-service.js";
import type { ZenMoneyDiff, ZenMoneyTransaction } from "../src/zenmoney/types.js";

describe("ZenMoneyWriteService", () => {
  it("creates an expense through queued pre-sync, diff, merge, and verification", async () => {
    const { service, snapshot, diff, syncForWrite, queue } = createService();

    const result = await service.createExpense({
      accountId: "account-1",
      amount: 12.5,
      date: "2026-06-22",
      tagIds: null,
      merchantId: null,
      payee: "Cafe",
      comment: "Lunch"
    });

    expect(queue.run).toHaveBeenCalledTimes(1);
    expect(syncForWrite).toHaveBeenCalledTimes(1);
    expect(diff).toHaveBeenCalledWith(
      expect.objectContaining({
        currentClientTimestamp: 1782122400,
        serverTimestamp: 10,
        transaction: [
          expect.objectContaining({
            id: "generated-id",
            outcome: 12.5,
            payee: "Cafe",
            changed: 1782122400
          })
        ]
      })
    );
    expect(snapshot.getTransaction("generated-id")).toMatchObject({ payee: "Cafe" });
    expect(result).toMatchObject({
      status: "applied",
      entity: "transaction",
      id: "generated-id",
      operation: "create",
      serverTimestampBefore: 10,
      serverTimestampAfter: 11,
      sentChanged: 1782122400,
      snapshotChanged: 1782122400
    });
  });

  it("uses the server timestamp produced by pre-sync for the write request", async () => {
    const snapshot = initializedSnapshot();
    const { service, diff } = createService({
      snapshot,
      syncForWrite: async () => {
        snapshot.mergeDiff({ serverTimestamp: 12 });
        return snapshot.getStatus();
      }
    });

    const result = await service.createExpense({
      accountId: "account-1",
      amount: 10,
      date: "2026-06-22",
      tagIds: null,
      merchantId: null,
      payee: null,
      comment: null
    });

    expect(diff.mock.calls[0]?.[0]).toMatchObject({ serverTimestamp: 12 });
    expect(result).toMatchObject({ status: "applied", serverTimestampBefore: 12 });
  });

  it("aborts update when expectedChanged differs after pre-sync", async () => {
    const snapshot = initializedSnapshotWithTransaction();
    const { service, diff } = createService({
      snapshot,
      syncForWrite: async () => {
        snapshot.mergeDiff({
          serverTimestamp: 11,
          transaction: [{ ...snapshot.getTransaction("tx-1")!, changed: 101, comment: "Remote" }]
        });
        return snapshot.getStatus();
      }
    });

    const result = await service.updateTransaction({
      id: "tx-1",
      expectedChanged: 100,
      patch: { comment: "Local" }
    });

    expect(diff).not.toHaveBeenCalled();
    expect(result).toEqual({
      status: "conflict",
      code: "pre_sync_conflict",
      entity: "transaction",
      id: "tx-1",
      expectedChanged: 100,
      actualChanged: 101,
      message: "Entity changed remotely; reload it before retrying."
    });
  });

  it("rejects update calls that omit expectedChanged at the service boundary", async () => {
    const snapshot = initializedSnapshotWithTransaction();
    const { service, diff } = createService({ snapshot });

    const result = await service.updateTransaction({
      id: "tx-1",
      patch: { comment: "Local" }
    } as any);

    expect(diff).not.toHaveBeenCalled();
    expect(result).toEqual({
      status: "conflict",
      code: "expected_changed_mismatch",
      entity: "transaction",
      id: "tx-1",
      message: "expectedChanged is required for update and delete operations."
    });
  });

  it("rejects create calls when the requested id already exists after pre-sync", async () => {
    const snapshot = initializedSnapshot();
    const { service, diff } = createService({ snapshot });

    const result = await service.createAccount({
      id: "account-1",
      title: "Duplicate",
      instrument: 840
    });

    expect(diff).not.toHaveBeenCalled();
    expect(result).toEqual({
      status: "conflict",
      code: "expected_changed_mismatch",
      entity: "account",
      id: "account-1",
      actualChanged: 1,
      message: "Entity already exists; reload it and use update with expectedChanged."
    });
  });

  it("creates a tag with allowed fields and returns the created snapshot record", async () => {
    const { service, snapshot, diff } = createService();

    const result = await service.createTag({
      title: "  Homelab  ",
      budgetIncome: false,
      budgetOutcome: true,
      required: false,
      showIncome: false,
      showOutcome: true,
      unknown: "drop-me"
    });

    expect(diff).toHaveBeenCalledWith(
      expect.objectContaining({
        tag: [
          {
            id: "generated-id",
            changed: 1782122400,
            user: 1,
            title: "Homelab",
            budgetIncome: false,
            budgetOutcome: true,
            required: false,
            showIncome: false,
            showOutcome: true
          }
        ]
      })
    );
    expect(snapshot.listTags({ includeArchived: true })).toMatchObject([
      { id: "generated-id", title: "Homelab" }
    ]);
    expect(readJson(await createReadHandlers(snapshot).zenmoney_list_tags({}))).toMatchObject([
      { id: "generated-id", title: "Homelab" }
    ]);
    expect(result).toMatchObject({
      status: "applied",
      entity: "tag",
      id: "generated-id",
      record: { id: "generated-id", title: "Homelab" }
    });
  });

  it("rejects an empty tag title before sending a diff", async () => {
    const { service, diff } = createService();

    const result = await service.createTag({ title: "   " });

    expect(diff).not.toHaveBeenCalled();
    expect(result).toMatchObject({
      status: "conflict",
      code: "validation_failed",
      entity: "tag",
      message: "title must not be empty"
    });
  });

  it("returns verification_failed when response does not confirm the write", async () => {
    const { service, snapshot } = createService({
      diff: async () => ({ serverTimestamp: 11, transaction: [] })
    });

    const result = await service.createExpense({
      accountId: "account-1",
      amount: 12.5,
      date: "2026-06-22",
      tagIds: null,
      merchantId: null,
      payee: "Cafe",
      comment: null
    });

    expect(result).toMatchObject({
      status: "conflict",
      code: "verification_failed",
      entity: "transaction",
      id: "generated-id"
    });
    expect(snapshot.serverTimestamp).toBe(11);
  });

  it("rejects invalid dates and negative amounts before sending a diff", async () => {
    const { service, diff } = createService();

    const invalidDate = await service.createExpense({
      accountId: "account-1",
      amount: 12.5,
      date: "2026-99-99",
      tagIds: null,
      merchantId: null,
      payee: null,
      comment: null
    });
    const negativeAmount = await service.createExpense({
      accountId: "account-1",
      amount: -1,
      date: "2026-06-22",
      tagIds: null,
      merchantId: null,
      payee: null,
      comment: null
    });

    expect(diff).not.toHaveBeenCalled();
    expect(invalidDate).toMatchObject({
      status: "conflict",
      code: "validation_failed",
      message: "Invalid date: 2026-99-99"
    });
    expect(negativeAmount).toMatchObject({
      status: "conflict",
      code: "validation_failed",
      message: "Amount must be nonnegative: amount"
    });
  });

  it("rejects missing references in updates before sending a diff", async () => {
    const snapshot = initializedSnapshotWithTransaction();
    const { service, diff } = createService({ snapshot });

    const result = await service.updateTransaction({
      id: "tx-1",
      expectedChanged: 100,
      patch: { outcomeAccount: "missing-account" }
    });

    expect(diff).not.toHaveBeenCalled();
    expect(result).toMatchObject({
      status: "conflict",
      code: "validation_failed",
      message: "Account not found: missing-account"
    });
  });

  it("rejects missing reminder references before sending a diff", async () => {
    const { service, diff } = createService();

    const result = await service.createReminderMarker({
      id: "marker-new",
      reminder: "missing-reminder"
    });

    expect(diff).not.toHaveBeenCalled();
    expect(result).toMatchObject({
      status: "conflict",
      code: "validation_failed",
      message: "Reminder not found: missing-reminder"
    });
  });

  it("soft-deletes transactions after expectedChanged validation", async () => {
    const snapshot = initializedSnapshotWithTransaction();
    const { service, snapshot: updatedSnapshot } = createService({ snapshot });

    const result = await service.deleteTransaction({
      id: "tx-1",
      expectedChanged: 100
    });

    expect(updatedSnapshot.getTransaction("tx-1")).toMatchObject({
      id: "tx-1",
      changed: 1782122400,
      deleted: true
    });
    expect(result).toMatchObject({
      status: "applied",
      entity: "transaction",
      operation: "delete"
    });
  });

  it("blocks unsafe account deletion when transactions reference it", async () => {
    const snapshot = initializedSnapshotWithTransaction();
    const { service, diff } = createService({ snapshot });

    const result = await service.deleteAccount({
      id: "account-1",
      expectedChanged: 1
    });

    expect(diff).not.toHaveBeenCalled();
    expect(result).toMatchObject({
      status: "conflict",
      code: "reference_conflict",
      entity: "account",
      id: "account-1"
    });
  });
});

function initializedSnapshot() {
  const snapshot = new ZenMoneySnapshot({ defaultResultLimit: 100, maxResultLimit: 500 });
  snapshot.mergeDiff({
    serverTimestamp: 10,
    user: [{ id: 1, currency: 840, parent: null, changed: 1 }],
    instrument: [
      { id: 840, title: "US Dollar", shortTitle: "USD", symbol: "$", rate: 1, changed: 1 }
    ],
    account: [{ id: "account-1", title: "Checking", instrument: 840, archive: false, changed: 1 }]
  });
  return snapshot;
}

function createReadHandlers(snapshot: ZenMoneySnapshot) {
  return createZenMoneyToolHandlers({
    syncService: { sync: vi.fn(), getStatus: () => snapshot.getStatus() },
    snapshot,
    suggest: vi.fn()
  });
}

function readJson(result: { content: Array<{ text?: string }> }) {
  return JSON.parse(result.content[0]?.text ?? "null") as unknown;
}

function initializedSnapshotWithTransaction() {
  const snapshot = initializedSnapshot();
  snapshot.mergeDiff({
    serverTimestamp: 10,
    transaction: [
      {
        id: "tx-1",
        changed: 100,
        created: 90,
        user: 1,
        deleted: false,
        incomeInstrument: 840,
        incomeAccount: "account-1",
        income: 0,
        outcomeInstrument: 840,
        outcomeAccount: "account-1",
        outcome: 10,
        tag: null,
        merchant: null,
        payee: "Cafe",
        originalPayee: null,
        comment: null,
        date: "2026-06-01",
        mcc: null,
        reminderMarker: null,
        opIncome: null,
        opIncomeInstrument: null,
        opOutcome: null,
        opOutcomeInstrument: null,
        latitude: null,
        longitude: null
      }
    ]
  });
  return snapshot;
}

function createService(options: {
  snapshot?: ZenMoneySnapshot;
  now?: () => Date;
  diff?: (request: Partial<ZenMoneyDiff> & { serverTimestamp: number }) => Promise<ZenMoneyDiff>;
  syncForWrite?: () => Promise<unknown>;
} = {}) {
  const snapshot = options.snapshot ?? initializedSnapshot();
  const diff = vi.fn(options.diff ?? (async (request) => ({
    serverTimestamp: 11,
    transaction: request.transaction as ZenMoneyTransaction[],
    account: request.account as ZenMoneyDiff["account"],
    tag: request.tag as ZenMoneyDiff["tag"],
    merchant: request.merchant as ZenMoneyDiff["merchant"],
    reminder: request.reminder as ZenMoneyDiff["reminder"],
    reminderMarker: request.reminderMarker as ZenMoneyDiff["reminderMarker"],
    deletion: request.deletion
  })));
  const syncForWrite = vi.fn(options.syncForWrite ?? (async () => snapshot.getStatus()));
  const queue = {
    run: vi.fn(async (operation: () => Promise<unknown>) => operation())
  };

  const service = new ZenMoneyWriteService({
    snapshot,
    client: { diff },
    syncService: { syncForWrite },
    operationQueue: queue,
    now: options.now ?? (() => new Date("2026-06-22T10:00:00.000Z")),
    randomId: () => "generated-id"
  });

  return { service, snapshot, diff, syncForWrite, queue };
}
