import { describe, expect, it } from "vitest";
import { ZenMoneySnapshot } from "../src/zenmoney/snapshot.js";

describe("ZenMoneySnapshot", () => {
  it("merges full and incremental diffs into memory maps", () => {
    const snapshot = createSnapshot();

    snapshot.mergeDiff({
      serverTimestamp: 10,
      account: [{ id: "account-1", title: "Cash", archive: false }],
      tag: [{ id: "tag-1", title: "Food" }],
      merchant: [{ id: "merchant-1", title: "Cafe" }],
      budget: [{ user: 1, tag: "tag-1", date: "2026-06-01", outcome: 1000 }],
      transaction: [
        {
          id: "tx-1",
          date: "2026-06-10",
          outcomeAccount: "account-1",
          incomeAccount: "account-1",
          outcome: 10,
          income: 0,
          tag: ["tag-1"],
          merchant: "merchant-1",
          payee: "Cafe",
          deleted: false
        }
      ]
    });

    snapshot.mergeDiff({
      serverTimestamp: 11,
      account: [{ id: "account-1", title: "Main cash", archive: false }],
      transaction: [
        {
          id: "tx-2",
          date: "2026-06-11",
          outcomeAccount: "account-1",
          incomeAccount: "account-1",
          outcome: 20,
          income: 0,
          deleted: false
        }
      ]
    });

    expect(snapshot.getStatus().serverTimestamp).toBe(11);
    expect(snapshot.listAccounts()).toMatchObject([{ id: "account-1", title: "Main cash" }]);
    expect(snapshot.listTransactions({ limit: 10 }).map((tx) => tx.id)).toEqual([
      "tx-2",
      "tx-1"
    ]);
    expect(snapshot.listBudgets()).toHaveLength(1);
  });

  it("removes entities from deletion records", () => {
    const snapshot = createSnapshot();
    snapshot.mergeDiff({
      serverTimestamp: 10,
      account: [{ id: "account-1", title: "Cash" }],
      transaction: [{ id: "tx-1", date: "2026-06-10", deleted: false }]
    });

    snapshot.mergeDiff({
      serverTimestamp: 11,
      deletion: [
        { object: "transaction", id: "tx-1" },
        { object: "account", id: "account-1" }
      ]
    });

    expect(snapshot.getTransaction("tx-1")).toBeUndefined();
    expect(snapshot.listAccounts()).toEqual([]);
  });

  it("preserves write-related entities and exposes direct getters", () => {
    const snapshot = createSnapshot();

    snapshot.mergeDiff({
      serverTimestamp: 100,
      instrument: [{ id: 1, title: "USD", shortTitle: "USD", symbol: "$", rate: 1, changed: 10 }],
      company: [{ id: 2, title: "Bank", changed: 10 }],
      user: [{ id: 3, login: "owner", currency: 1, parent: null, changed: 10 }],
      account: [{ id: "account-1", user: 3, title: "Checking", instrument: 1, archive: false, changed: 10 }],
      tag: [{ id: "tag-parent", user: 3, title: "Food", parent: null, changed: 10 }],
      merchant: [{ id: "merchant-1", user: 3, title: "Cafe", changed: 10 }],
      reminder: [
        {
          id: "reminder-1",
          user: 3,
          incomeInstrument: 1,
          incomeAccount: "account-1",
          income: 0,
          outcomeInstrument: 1,
          outcomeAccount: "account-1",
          outcome: 10,
          tag: ["tag-parent"],
          merchant: "merchant-1",
          payee: "Cafe",
          comment: null,
          interval: null,
          step: null,
          points: null,
          startDate: "2026-06-01",
          endDate: null,
          notify: false,
          changed: 10
        }
      ],
      reminderMarker: [
        {
          id: "marker-1",
          user: 3,
          incomeInstrument: 1,
          incomeAccount: "account-1",
          income: 0,
          outcomeInstrument: 1,
          outcomeAccount: "account-1",
          outcome: 10,
          tag: ["tag-parent"],
          merchant: "merchant-1",
          payee: "Cafe",
          comment: null,
          date: "2026-06-01",
          reminder: "reminder-1",
          state: "planned",
          notify: false,
          changed: 10
        }
      ]
    });

    expect(snapshot.getInstrument(1)).toMatchObject({ shortTitle: "USD" });
    expect(snapshot.getCompany(2)).toMatchObject({ title: "Bank" });
    expect(snapshot.getUser(3)).toMatchObject({ currency: 1 });
    expect(snapshot.getPrimaryUser()).toMatchObject({ id: 3 });
    expect(snapshot.getAccount("account-1")).toMatchObject({ title: "Checking" });
    expect(snapshot.getTag("tag-parent")).toMatchObject({ title: "Food" });
    expect(snapshot.getMerchant("merchant-1")).toMatchObject({ title: "Cafe" });
    expect(snapshot.getReminder("reminder-1")).toMatchObject({ payee: "Cafe" });
    expect(snapshot.getReminderMarker("marker-1")).toMatchObject({ state: "planned" });
  });

  it("detects references that block unsafe deletion", () => {
    const snapshot = createSnapshot();
    snapshot.mergeDiff({
      serverTimestamp: 100,
      account: [{ id: "account-1", title: "Checking", archive: false, changed: 10 }],
      tag: [
        { id: "tag-parent", title: "Food", parent: null, archive: false, changed: 10 },
        { id: "tag-child", title: "Cafe", parent: "tag-parent", archive: false, changed: 10 }
      ],
      merchant: [{ id: "merchant-1", title: "Cafe", changed: 10 }],
      transaction: [
        {
          id: "tx-1",
          date: "2026-06-01",
          incomeAccount: "account-1",
          outcomeAccount: "account-1",
          tag: ["tag-parent"],
          merchant: "merchant-1",
          payee: "Cafe",
          deleted: false,
          changed: 10
        }
      ]
    });

    expect(snapshot.hasTransactionsForAccount("account-1")).toBe(true);
    expect(snapshot.hasTransactionsForTag("tag-parent")).toBe(true);
    expect(snapshot.hasChildTags("tag-parent")).toBe(true);
    expect(snapshot.hasTransactionsForMerchant("merchant-1")).toBe(true);
    expect(snapshot.hasTransactionsForAccount("missing")).toBe(false);
  });

  it("filters archived and deleted records by default", () => {
    const snapshot = createSnapshot();
    snapshot.mergeDiff({
      serverTimestamp: 10,
      account: [
        { id: "active-account", title: "Active", archive: false },
        { id: "archived-account", title: "Archived", archive: true }
      ],
      tag: [
        { id: "active-tag", title: "Active", archive: false },
        { id: "archived-tag", title: "Archived", archive: true }
      ],
      transaction: [
        { id: "active-tx", date: "2026-06-10", deleted: false },
        { id: "deleted-tx", date: "2026-06-11", deleted: true }
      ]
    });

    expect(snapshot.listAccounts().map((account) => account.id)).toEqual(["active-account"]);
    expect(snapshot.listAccounts({ includeArchived: true }).map((account) => account.id)).toEqual([
      "active-account",
      "archived-account"
    ]);
    expect(snapshot.listTags().map((tag) => tag.id)).toEqual(["active-tag"]);
    expect(snapshot.listTags({ includeArchived: true }).map((tag) => tag.id)).toEqual([
      "active-tag",
      "archived-tag"
    ]);
    expect(snapshot.listTransactions({ limit: 10 }).map((tx) => tx.id)).toEqual(["active-tx"]);
    expect(snapshot.listTransactions({ includeDeleted: true, limit: 10 }).map((tx) => tx.id)).toEqual([
      "deleted-tx",
      "active-tx"
    ]);
  });

  it("filters transactions by date, account, tag, merchant, and payee", () => {
    const snapshot = createSnapshot();
    snapshot.mergeDiff({
      serverTimestamp: 10,
      transaction: [
        {
          id: "match",
          date: "2026-06-10",
          incomeAccount: "account-income",
          outcomeAccount: "account-outcome",
          tag: ["tag-food"],
          merchant: "merchant-cafe",
          payee: "Blue Cafe",
          deleted: false
        },
        {
          id: "wrong-date",
          date: "2026-05-01",
          incomeAccount: "account-income",
          outcomeAccount: "account-outcome",
          tag: ["tag-food"],
          merchant: "merchant-cafe",
          payee: "Blue Cafe",
          deleted: false
        },
        {
          id: "wrong-payee",
          date: "2026-06-10",
          incomeAccount: "other",
          outcomeAccount: "other",
          tag: ["tag-other"],
          merchant: "merchant-other",
          payee: "Store",
          deleted: false
        }
      ]
    });

    expect(
      snapshot.listTransactions({
        dateFrom: "2026-06-01",
        dateTo: "2026-06-30",
        accountId: "account-outcome",
        tagId: "tag-food",
        merchantId: "merchant-cafe",
        payee: "blue",
        limit: 10
      })
    ).toMatchObject([{ id: "match" }]);
  });

  it("caps result limits and reports counts", () => {
    const snapshot = createSnapshot({ defaultResultLimit: 2, maxResultLimit: 3 });
    snapshot.mergeDiff({
      serverTimestamp: 10,
      transaction: [
        { id: "tx-1", date: "2026-06-01", deleted: false },
        { id: "tx-2", date: "2026-06-02", deleted: false },
        { id: "tx-3", date: "2026-06-03", deleted: false },
        { id: "tx-4", date: "2026-06-04", deleted: false }
      ]
    });

    expect(snapshot.listTransactions().map((tx) => tx.id)).toEqual(["tx-4", "tx-3"]);
    expect(snapshot.listTransactions({ limit: 99 }).map((tx) => tx.id)).toEqual([
      "tx-4",
      "tx-3",
      "tx-2"
    ]);
    expect(snapshot.getStatus()).toMatchObject({
      initialized: true,
      serverTimestamp: 10,
      counts: {
        transactions: 4
      }
    });
  });
});

function createSnapshot(options = {}) {
  return new ZenMoneySnapshot({
    defaultResultLimit: 100,
    maxResultLimit: 500,
    ...options
  });
}
