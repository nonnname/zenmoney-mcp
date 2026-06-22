import type { ZenMoneySnapshot } from "./snapshot.js";
import type {
  ZenMoneyAccount,
  ZenMoneyDeletion,
  ZenMoneyMerchant,
  ZenMoneyReminder,
  ZenMoneyReminderMarker,
  ZenMoneyTag,
  ZenMoneyTransaction
} from "./types.js";

export const TRANSACTION_PATCH_FIELDS = [
  "date",
  "incomeInstrument",
  "incomeAccount",
  "income",
  "outcomeInstrument",
  "outcomeAccount",
  "outcome",
  "tag",
  "merchant",
  "payee",
  "originalPayee",
  "comment",
  "mcc",
  "reminderMarker",
  "opIncome",
  "opIncomeInstrument",
  "opOutcome",
  "opOutcomeInstrument",
  "latitude",
  "longitude",
  "hold"
] as const;

export const ACCOUNT_PATCH_FIELDS = [
  "title",
  "role",
  "instrument",
  "company",
  "type",
  "syncID",
  "balance",
  "startBalance",
  "creditLimit",
  "inBalance",
  "savings",
  "enableCorrection",
  "enableSMS",
  "archive",
  "capitalization",
  "percent",
  "startDate",
  "endDateOffset",
  "endDateOffsetInterval",
  "payoffStep",
  "payoffInterval"
] as const;

export const TAG_PATCH_FIELDS = [
  "title",
  "parent",
  "icon",
  "picture",
  "color",
  "showIncome",
  "showOutcome",
  "budgetIncome",
  "budgetOutcome",
  "required"
] as const;

export const MERCHANT_PATCH_FIELDS = ["title"] as const;

export const REMINDER_PATCH_FIELDS = [
  "incomeInstrument",
  "incomeAccount",
  "income",
  "outcomeInstrument",
  "outcomeAccount",
  "outcome",
  "tag",
  "merchant",
  "payee",
  "comment",
  "interval",
  "step",
  "points",
  "startDate",
  "endDate",
  "notify"
] as const;

export const REMINDER_MARKER_PATCH_FIELDS = [
  "incomeInstrument",
  "incomeAccount",
  "income",
  "outcomeInstrument",
  "outcomeAccount",
  "outcome",
  "tag",
  "merchant",
  "payee",
  "comment",
  "date",
  "reminder",
  "state",
  "notify"
] as const;

export type CreateTransactionInput = {
  id: string;
  changed: number;
  incomeInstrument: number;
  incomeAccount: string;
  income: number;
  outcomeInstrument: number;
  outcomeAccount: string;
  outcome: number;
  tag?: string[] | null;
  merchant?: string | null;
  payee?: string | null;
  originalPayee?: string | null;
  comment?: string | null;
  date: string;
  mcc?: number | null;
  reminderMarker?: string | null;
  opIncome?: number | null;
  opIncomeInstrument?: number | null;
  opOutcome?: number | null;
  opOutcomeInstrument?: number | null;
  latitude?: number | null;
  longitude?: number | null;
  hold?: unknown | null;
};

export type CreateExpenseInput = {
  id: string;
  changed: number;
  accountId: string;
  amount: number;
  date: string;
  tagIds?: string[] | null;
  merchantId?: string | null;
  payee?: string | null;
  comment?: string | null;
};

export type CreateIncomeInput = CreateExpenseInput;

export type CreateTransferInput = {
  id: string;
  changed: number;
  fromAccountId: string;
  toAccountId: string;
  outcomeAmount: number;
  incomeAmount?: number;
  date: string;
  comment?: string | null;
};

export function buildCreateTransaction(
  snapshot: ZenMoneySnapshot,
  input: CreateTransactionInput
): ZenMoneyTransaction {
  const user = requireUserId(snapshot);
  requireAccount(snapshot, input.incomeAccount);
  requireAccount(snapshot, input.outcomeAccount);
  validateTags(snapshot, input.tag);
  validateMerchant(snapshot, input.merchant);

  return {
    id: input.id,
    changed: input.changed,
    created: input.changed,
    user,
    deleted: false,
    hold: input.hold ?? null,
    incomeInstrument: input.incomeInstrument,
    incomeAccount: input.incomeAccount,
    income: input.income,
    outcomeInstrument: input.outcomeInstrument,
    outcomeAccount: input.outcomeAccount,
    outcome: input.outcome,
    tag: input.tag ?? null,
    merchant: input.merchant ?? null,
    payee: input.payee ?? null,
    originalPayee: input.originalPayee ?? null,
    comment: input.comment ?? null,
    date: input.date,
    mcc: input.mcc ?? null,
    reminderMarker: input.reminderMarker ?? null,
    opIncome: input.opIncome ?? null,
    opIncomeInstrument: input.opIncomeInstrument ?? null,
    opOutcome: input.opOutcome ?? null,
    opOutcomeInstrument: input.opOutcomeInstrument ?? null,
    latitude: input.latitude ?? null,
    longitude: input.longitude ?? null
  };
}

export function buildCreateExpense(
  snapshot: ZenMoneySnapshot,
  input: CreateExpenseInput
): ZenMoneyTransaction {
  const account = requireAccountWithInstrument(snapshot, input.accountId);

  return buildCreateTransaction(snapshot, {
    id: input.id,
    changed: input.changed,
    incomeInstrument: account.instrument,
    incomeAccount: input.accountId,
    income: 0,
    outcomeInstrument: account.instrument,
    outcomeAccount: input.accountId,
    outcome: input.amount,
    tag: input.tagIds ?? null,
    merchant: input.merchantId ?? null,
    payee: input.payee ?? null,
    comment: input.comment ?? null,
    date: input.date
  });
}

export function buildCreateIncome(
  snapshot: ZenMoneySnapshot,
  input: CreateIncomeInput
): ZenMoneyTransaction {
  const account = requireAccountWithInstrument(snapshot, input.accountId);

  return buildCreateTransaction(snapshot, {
    id: input.id,
    changed: input.changed,
    incomeInstrument: account.instrument,
    incomeAccount: input.accountId,
    income: input.amount,
    outcomeInstrument: account.instrument,
    outcomeAccount: input.accountId,
    outcome: 0,
    tag: input.tagIds ?? null,
    merchant: input.merchantId ?? null,
    payee: input.payee ?? null,
    comment: input.comment ?? null,
    date: input.date
  });
}

export function buildCreateTransfer(
  snapshot: ZenMoneySnapshot,
  input: CreateTransferInput
): ZenMoneyTransaction {
  const fromAccount = requireAccountWithInstrument(snapshot, input.fromAccountId);
  const toAccount = requireAccountWithInstrument(snapshot, input.toAccountId);
  const sameInstrument = fromAccount.instrument === toAccount.instrument;
  const incomeAmount = input.incomeAmount ?? (sameInstrument ? input.outcomeAmount : undefined);

  if (incomeAmount === undefined) {
    throw new Error("incomeAmount is required for cross-currency transfers");
  }

  return buildCreateTransaction(snapshot, {
    id: input.id,
    changed: input.changed,
    incomeInstrument: toAccount.instrument,
    incomeAccount: input.toAccountId,
    income: incomeAmount,
    outcomeInstrument: fromAccount.instrument,
    outcomeAccount: input.fromAccountId,
    outcome: input.outcomeAmount,
    tag: null,
    merchant: null,
    payee: null,
    comment: input.comment ?? null,
    date: input.date
  });
}

export function buildUpdateTransaction(
  existing: ZenMoneyTransaction,
  input: { changed: number; patch: Record<string, unknown> }
): ZenMoneyTransaction {
  return applyPatch(existing, input.patch, TRANSACTION_PATCH_FIELDS, input.changed);
}

export function buildSoftDeleteTransaction(
  existing: ZenMoneyTransaction,
  changed: number
): ZenMoneyTransaction {
  return {
    ...existing,
    changed,
    deleted: true
  };
}

export function buildCreateAccount(account: ZenMoneyAccount): ZenMoneyAccount {
  return { ...account };
}

export function buildUpdateAccount(
  existing: ZenMoneyAccount,
  input: { changed: number; patch: Record<string, unknown> }
): ZenMoneyAccount {
  return applyPatch(existing, input.patch, ACCOUNT_PATCH_FIELDS, input.changed);
}

export function buildCreateTag(tag: ZenMoneyTag): ZenMoneyTag {
  return { ...tag };
}

export function buildUpdateTag(
  existing: ZenMoneyTag,
  input: { changed: number; patch: Record<string, unknown> }
): ZenMoneyTag {
  return applyPatch(existing, input.patch, TAG_PATCH_FIELDS, input.changed);
}

export function buildCreateMerchant(merchant: ZenMoneyMerchant): ZenMoneyMerchant {
  return { ...merchant };
}

export function buildUpdateMerchant(
  existing: ZenMoneyMerchant,
  input: { changed: number; patch: Record<string, unknown> }
): ZenMoneyMerchant {
  return applyPatch(existing, input.patch, MERCHANT_PATCH_FIELDS, input.changed);
}

export function buildCreateReminder(reminder: ZenMoneyReminder): ZenMoneyReminder {
  return { ...reminder };
}

export function buildUpdateReminder(
  existing: ZenMoneyReminder,
  input: { changed: number; patch: Record<string, unknown> }
): ZenMoneyReminder {
  return applyPatch(existing, input.patch, REMINDER_PATCH_FIELDS, input.changed);
}

export function buildCreateReminderMarker(
  marker: ZenMoneyReminderMarker
): ZenMoneyReminderMarker {
  return { ...marker };
}

export function buildUpdateReminderMarker(
  existing: ZenMoneyReminderMarker,
  input: { changed: number; patch: Record<string, unknown> }
): ZenMoneyReminderMarker {
  return applyPatch(existing, input.patch, REMINDER_MARKER_PATCH_FIELDS, input.changed);
}

export function applyPatch<T extends Record<string, unknown>>(
  existing: T,
  patch: Record<string, unknown>,
  allowedFields: readonly string[],
  changed: number
): T {
  const allowed = new Set(allowedFields);
  for (const field of Object.keys(patch)) {
    if (!allowed.has(field)) {
      throw new Error(`Unsupported patch field: ${field}`);
    }
  }

  return {
    ...existing,
    ...patch,
    changed
  };
}

export function buildDeleteRecord(
  object: string,
  id: string,
  stamp: number,
  user?: number
): ZenMoneyDeletion {
  return {
    id,
    object,
    stamp,
    ...(user === undefined ? {} : { user })
  };
}

function requireUserId(snapshot: ZenMoneySnapshot): number {
  const user = snapshot.getPrimaryUser();
  if (!user) {
    throw new Error("User not found; run zenmoney_sync");
  }

  return user.id;
}

function requireAccount(snapshot: ZenMoneySnapshot, id: string): ZenMoneyAccount {
  const account = snapshot.getAccount(id);
  if (!account) {
    throw new Error(`Account not found: ${id}`);
  }

  return account;
}

function requireAccountWithInstrument(
  snapshot: ZenMoneySnapshot,
  id: string
): ZenMoneyAccount & { instrument: number } {
  const account = requireAccount(snapshot, id);
  if (account.instrument === undefined || account.instrument === null) {
    throw new Error(`Account has no instrument: ${id}`);
  }

  return account as ZenMoneyAccount & { instrument: number };
}

function validateTags(snapshot: ZenMoneySnapshot, ids: string[] | null | undefined): void {
  for (const id of ids ?? []) {
    if (!snapshot.getTag(id)) {
      throw new Error(`Tag not found: ${id}`);
    }
  }
}

function validateMerchant(snapshot: ZenMoneySnapshot, id: string | null | undefined): void {
  if (id && !snapshot.getMerchant(id)) {
    throw new Error(`Merchant not found: ${id}`);
  }
}
