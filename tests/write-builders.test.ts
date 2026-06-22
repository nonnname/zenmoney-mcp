import { describe, expect, it } from "vitest";
import { ZenMoneySnapshot } from "../src/zenmoney/snapshot.js";
import {
  applyPatch,
  buildCreateAccount,
  buildCreateExpense,
  buildCreateIncome,
  buildCreateMerchant,
  buildCreateReminder,
  buildCreateReminderMarker,
  buildCreateTag,
  buildCreateTransaction,
  buildCreateTransfer,
  buildDeleteRecord,
  buildSoftDeleteTransaction,
  buildUpdateTransaction
} from "../src/zenmoney/write-builders.js";

describe("transaction write builders", () => {
  it("builds a raw transaction with explicit account and amount fields", () => {
    const snapshot = snapshotWithBasics();
    const tx = buildCreateTransaction(snapshot, {
      id: "raw-tx",
      changed: 99,
      incomeInstrument: 840,
      incomeAccount: "account-usd",
      income: 0,
      outcomeInstrument: 840,
      outcomeAccount: "account-usd",
      outcome: 33,
      tag: ["tag-food"],
      merchant: "merchant-cafe",
      payee: "Cafe",
      originalPayee: null,
      comment: "Manual",
      date: "2026-06-02",
      mcc: null,
      reminderMarker: null,
      opIncome: null,
      opIncomeInstrument: null,
      opOutcome: null,
      opOutcomeInstrument: null,
      latitude: null,
      longitude: null,
      hold: null
    });

    expect(tx).toMatchObject({
      id: "raw-tx",
      changed: 99,
      created: 99,
      user: 1,
      deleted: false,
      incomeAccount: "account-usd",
      outcomeAccount: "account-usd",
      outcome: 33,
      comment: "Manual"
    });
  });

  it("builds an expense transaction", () => {
    const snapshot = snapshotWithBasics();
    const tx = buildCreateExpense(snapshot, {
      id: "new-tx",
      changed: 100,
      accountId: "account-usd",
      amount: 12.5,
      date: "2026-06-02",
      tagIds: ["tag-food"],
      merchantId: "merchant-cafe",
      payee: "Cafe",
      comment: "Lunch"
    });

    expect(tx).toMatchObject({
      id: "new-tx",
      changed: 100,
      created: 100,
      user: 1,
      deleted: false,
      incomeInstrument: 840,
      incomeAccount: "account-usd",
      income: 0,
      outcomeInstrument: 840,
      outcomeAccount: "account-usd",
      outcome: 12.5,
      tag: ["tag-food"],
      merchant: "merchant-cafe",
      payee: "Cafe",
      comment: "Lunch",
      date: "2026-06-02"
    });
  });

  it("builds an income transaction", () => {
    const snapshot = snapshotWithBasics();
    const tx = buildCreateIncome(snapshot, {
      id: "new-income",
      changed: 101,
      accountId: "account-usd",
      amount: 2000,
      date: "2026-06-03",
      tagIds: null,
      merchantId: null,
      payee: "Employer",
      comment: null
    });

    expect(tx.income).toBe(2000);
    expect(tx.outcome).toBe(0);
    expect(tx.incomeAccount).toBe("account-usd");
    expect(tx.outcomeAccount).toBe("account-usd");
  });

  it("requires destination amount for cross-currency transfer", () => {
    const snapshot = snapshotWithBasics();

    expect(() =>
      buildCreateTransfer(snapshot, {
        id: "transfer-1",
        changed: 102,
        fromAccountId: "account-usd",
        toAccountId: "account-eur",
        outcomeAmount: 100,
        incomeAmount: undefined,
        date: "2026-06-04",
        comment: null
      })
    ).toThrow("incomeAmount is required for cross-currency transfers");
  });

  it("builds a cross-currency transfer when both amounts are present", () => {
    const snapshot = snapshotWithBasics();
    const tx = buildCreateTransfer(snapshot, {
      id: "transfer-2",
      changed: 103,
      fromAccountId: "account-usd",
      toAccountId: "account-eur",
      outcomeAmount: 100,
      incomeAmount: 92,
      date: "2026-06-04",
      comment: "FX"
    });

    expect(tx).toMatchObject({
      incomeAccount: "account-eur",
      outcomeAccount: "account-usd",
      incomeInstrument: 978,
      outcomeInstrument: 840,
      income: 92,
      outcome: 100
    });
  });

  it("updates a transaction by preserving existing fields", () => {
    const snapshot = snapshotWithBasics();
    const existing = snapshot.getTransaction("tx-1");
    expect(existing).toBeDefined();

    const updated = buildUpdateTransaction(existing!, {
      changed: 104,
      patch: {
        comment: "Updated",
        tag: []
      }
    });

    expect(updated).toMatchObject({
      id: "tx-1",
      changed: 104,
      created: 40,
      outcome: 25,
      comment: "Updated",
      tag: []
    });
  });

  it("builds a soft-delete transaction update", () => {
    const snapshot = snapshotWithBasics();
    const existing = snapshot.getTransaction("tx-1");
    expect(existing).toBeDefined();

    const deleted = buildSoftDeleteTransaction(existing!, 105);

    expect(deleted.deleted).toBe(true);
    expect(deleted.changed).toBe(105);
    expect(deleted.id).toBe("tx-1");
  });
});

describe("generic write builders", () => {
  it("builds account, tag, merchant, reminder, and reminder marker create entities", () => {
    const account = buildCreateAccount({
      id: "account-new",
      changed: 300,
      user: 1,
      title: "Cash",
      type: "cash",
      instrument: 840,
      company: null,
      role: null,
      syncID: null,
      balance: 0,
      startBalance: 0,
      creditLimit: null,
      inBalance: true,
      savings: false,
      enableCorrection: false,
      enableSMS: false,
      archive: false,
      capitalization: null,
      percent: null,
      startDate: null,
      endDateOffset: null,
      endDateOffsetInterval: null,
      payoffStep: null,
      payoffInterval: null
    });
    const tag = buildCreateTag({
      id: "tag-new",
      changed: 300,
      user: 1,
      title: "Groceries",
      parent: null,
      icon: null,
      picture: null,
      color: null,
      showIncome: false,
      showOutcome: true,
      budgetIncome: false,
      budgetOutcome: true,
      required: null
    });
    const merchant = buildCreateMerchant({
      id: "merchant-new",
      changed: 300,
      user: 1,
      title: "Market"
    });
    const reminder = buildCreateReminder({
      id: "reminder-new",
      changed: 300,
      user: 1,
      incomeInstrument: 840,
      incomeAccount: "account-usd",
      income: 0,
      outcomeInstrument: 840,
      outcomeAccount: "account-usd",
      outcome: 10,
      tag: null,
      merchant: null,
      payee: "Rent",
      comment: null,
      interval: "month",
      step: 1,
      points: null,
      startDate: "2026-07-01",
      endDate: null,
      notify: false
    });
    const marker = buildCreateReminderMarker({
      id: "marker-new",
      changed: 300,
      user: 1,
      incomeInstrument: 840,
      incomeAccount: "account-usd",
      income: 0,
      outcomeInstrument: 840,
      outcomeAccount: "account-usd",
      outcome: 10,
      tag: null,
      merchant: null,
      payee: "Rent",
      comment: null,
      date: "2026-07-01",
      reminder: "reminder-new",
      state: "planned",
      notify: false
    });

    expect(account).toMatchObject({ id: "account-new", changed: 300, user: 1 });
    expect(tag).toMatchObject({ id: "tag-new", title: "Groceries", showOutcome: true });
    expect(merchant).toMatchObject({ id: "merchant-new", title: "Market" });
    expect(reminder).toMatchObject({ id: "reminder-new", interval: "month" });
    expect(marker).toMatchObject({ id: "marker-new", state: "planned" });
  });

  it("applies allowed patches and rejects unsupported fields", () => {
    const result = applyPatch(
      { id: "tag-1", title: "Food", changed: 1, user: 1 },
      { title: "Groceries" },
      ["title"],
      200
    );

    expect(result).toEqual({ id: "tag-1", title: "Groceries", changed: 200, user: 1 });

    expect(() =>
      applyPatch(
        { id: "tag-1", title: "Food", changed: 1, user: 1 },
        { user: 2 },
        ["title"],
        201
      )
    ).toThrow("Unsupported patch field: user");
  });

  it("builds deletion records", () => {
    expect(buildDeleteRecord("merchant", "merchant-1", 300, 1)).toEqual({
      id: "merchant-1",
      object: "merchant",
      stamp: 300,
      user: 1
    });
  });
});

function snapshotWithBasics() {
  const snapshot = new ZenMoneySnapshot({ defaultResultLimit: 100, maxResultLimit: 500 });
  snapshot.mergeDiff({
    serverTimestamp: 10,
    user: [{ id: 1, currency: 840, parent: null, changed: 1 }],
    instrument: [
      { id: 840, title: "US Dollar", shortTitle: "USD", symbol: "$", rate: 1, changed: 1 },
      { id: 978, title: "Euro", shortTitle: "EUR", symbol: "EUR", rate: 1.1, changed: 1 }
    ],
    account: [
      { id: "account-usd", title: "Checking", instrument: 840, archive: false, changed: 1 },
      { id: "account-eur", title: "Euro Card", instrument: 978, archive: false, changed: 1 }
    ],
    tag: [{ id: "tag-food", title: "Food", parent: null, archive: false, changed: 1 }],
    merchant: [{ id: "merchant-cafe", title: "Cafe", changed: 1 }],
    transaction: [
      {
        id: "tx-1",
        changed: 50,
        created: 40,
        user: 1,
        deleted: false,
        hold: null,
        incomeInstrument: 840,
        incomeAccount: "account-usd",
        income: 0,
        outcomeInstrument: 840,
        outcomeAccount: "account-usd",
        outcome: 25,
        tag: ["tag-food"],
        merchant: "merchant-cafe",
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
