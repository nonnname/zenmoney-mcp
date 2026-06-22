import { randomUUID } from "node:crypto";
import type { ZenMoneySnapshot } from "./snapshot.js";
import type {
  ZenMoneyAccount,
  ZenMoneyDiff,
  ZenMoneyEntity,
  ZenMoneyMerchant,
  ZenMoneyReminder,
  ZenMoneyReminderMarker,
  ZenMoneyTag,
  ZenMoneyTransaction
} from "./types.js";
import {
  appliedWriteResult,
  conflictWriteResult,
  writeVerificationFailed,
  type ConflictWriteResult,
  type WriteEntityType,
  type WriteOperation,
  type WriteResult
} from "./conflicts.js";
import {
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
  buildUpdateAccount,
  buildUpdateMerchant,
  buildUpdateReminder,
  buildUpdateReminderMarker,
  buildUpdateTag,
  buildUpdateTransaction,
  type CreateExpenseInput,
  type CreateIncomeInput,
  type CreateTransactionInput,
  type CreateTransferInput
} from "./write-builders.js";

export type WriteClientLike = {
  diff(request: Partial<ZenMoneyDiff> & { serverTimestamp: number }): Promise<ZenMoneyDiff>;
};

export type WriteSyncServiceLike = {
  syncForWrite(options?: { full?: boolean }): Promise<unknown>;
};

export type WriteQueueLike = {
  run<T>(operation: () => Promise<T> | T): Promise<T>;
};

export type ZenMoneyWriteServiceOptions = {
  snapshot: ZenMoneySnapshot;
  client: WriteClientLike;
  syncService: WriteSyncServiceLike;
  operationQueue: WriteQueueLike;
  now?: () => Date;
  randomId?: () => string;
};

type ExistingEntity = ZenMoneyEntity & {
  id: string;
  state?: unknown;
};

type VerificationOutcome =
  | { ok: true; snapshotChanged?: number }
  | {
      ok: false;
      code?: "remote_won";
      actualChanged?: number;
      message?: string;
    };

type MutationSpec = {
  entity: WriteEntityType;
  operation: WriteOperation;
  id: string;
  expectedChanged?: number;
  getExisting?: () => ExistingEntity | undefined;
  isDeleted?: (entity: ExistingEntity) => boolean;
  preflight?: () => ConflictWriteResult | undefined;
  build: (changed: number) => Partial<ZenMoneyDiff>;
  verify: (changed: number) => VerificationOutcome;
  record?: () => unknown;
};

export class ZenMoneyWriteService {
  private readonly snapshot: ZenMoneySnapshot;
  private readonly client: WriteClientLike;
  private readonly syncService: WriteSyncServiceLike;
  private readonly operationQueue: WriteQueueLike;
  private readonly now: () => Date;
  private readonly randomId: () => string;

  constructor(options: ZenMoneyWriteServiceOptions) {
    this.snapshot = options.snapshot;
    this.client = options.client;
    this.syncService = options.syncService;
    this.operationQueue = options.operationQueue;
    this.now = options.now ?? (() => new Date());
    this.randomId = options.randomId ?? randomUUID;
  }

  createTransaction(input: Record<string, unknown>): Promise<WriteResult> {
    const id = this.resolveId(input);
    return this.runMutation({
      entity: "transaction",
      operation: "create",
      id,
      getExisting: () => this.snapshot.getTransaction(id),
      build: (changed) => ({
        transaction: [
          buildCreateTransaction(this.snapshot, this.validateTransactionFields({
            ...input,
            id,
            changed
          }) as unknown as CreateTransactionInput)
        ]
      }),
      verify: (changed) => verifyChanged(this.snapshot.getTransaction(id), changed)
    });
  }

  createExpense(input: Omit<CreateExpenseInput, "id" | "changed">): Promise<WriteResult> {
    const id = this.randomId();
    return this.runMutation({
      entity: "transaction",
      operation: "create",
      id,
      getExisting: () => this.snapshot.getTransaction(id),
      build: (changed) => ({
        transaction: [
          buildCreateExpense(
            this.snapshot,
            this.validateExpenseFields({ ...input, id, changed })
          )
        ]
      }),
      verify: (changed) => verifyChanged(this.snapshot.getTransaction(id), changed)
    });
  }

  createIncome(input: Omit<CreateIncomeInput, "id" | "changed">): Promise<WriteResult> {
    const id = this.randomId();
    return this.runMutation({
      entity: "transaction",
      operation: "create",
      id,
      getExisting: () => this.snapshot.getTransaction(id),
      build: (changed) => ({
        transaction: [
          buildCreateIncome(
            this.snapshot,
            this.validateExpenseFields({ ...input, id, changed })
          )
        ]
      }),
      verify: (changed) => verifyChanged(this.snapshot.getTransaction(id), changed)
    });
  }

  createTransfer(input: Omit<CreateTransferInput, "id" | "changed">): Promise<WriteResult> {
    const id = this.randomId();
    return this.runMutation({
      entity: "transaction",
      operation: "create",
      id,
      getExisting: () => this.snapshot.getTransaction(id),
      build: (changed) => ({
        transaction: [
          buildCreateTransfer(
            this.snapshot,
            this.validateTransferFields({ ...input, id, changed })
          )
        ]
      }),
      verify: (changed) => verifyChanged(this.snapshot.getTransaction(id), changed)
    });
  }

  updateTransaction(input: {
    id: string;
    expectedChanged: number;
    patch: Record<string, unknown>;
  }): Promise<WriteResult> {
    return this.runMutation({
      entity: "transaction",
      operation: "update",
      id: input.id,
      expectedChanged: input.expectedChanged,
      getExisting: () => this.snapshot.getTransaction(input.id),
      isDeleted: (entity) => entity.deleted === true,
      build: (changed) => ({
        transaction: [
          buildUpdateTransaction(this.snapshot.getTransaction(input.id)!, {
            changed,
            patch: this.validateTransactionFields(input.patch)
          })
        ]
      }),
      verify: (changed) =>
        verifyChangedAndPatch(this.snapshot.getTransaction(input.id), changed, input.patch)
    });
  }

  deleteTransaction(input: { id: string; expectedChanged: number }): Promise<WriteResult> {
    return this.runMutation({
      entity: "transaction",
      operation: "delete",
      id: input.id,
      expectedChanged: input.expectedChanged,
      getExisting: () => this.snapshot.getTransaction(input.id),
      isDeleted: (entity) => entity.deleted === true,
      build: (changed) => ({
        transaction: [buildSoftDeleteTransaction(this.snapshot.getTransaction(input.id)!, changed)]
      }),
      verify: (changed) => {
        const transaction = this.snapshot.getTransaction(input.id);
        return transaction?.deleted === true
          ? verifyChanged(transaction, changed)
          : { ok: false };
      }
    });
  }

  createAccount(input: Record<string, unknown>): Promise<WriteResult> {
    const id = this.resolveId(input);
    return this.runMutation({
      entity: "account",
      operation: "create",
      id,
      getExisting: () => this.snapshot.getAccount(id),
      build: (changed) => ({
        account: [buildCreateAccount(this.withEntityDefaults(input, id, changed) as ZenMoneyAccount)]
      }),
      verify: (changed) => verifyChanged(this.snapshot.getAccount(id), changed)
    });
  }

  updateAccount(input: {
    id: string;
    expectedChanged: number;
    patch: Record<string, unknown>;
  }): Promise<WriteResult> {
    return this.runMutation({
      entity: "account",
      operation: "update",
      id: input.id,
      expectedChanged: input.expectedChanged,
      getExisting: () => this.snapshot.getAccount(input.id),
      build: (changed) => ({
        account: [
          buildUpdateAccount(this.snapshot.getAccount(input.id)!, {
            changed,
            patch: input.patch
          })
        ]
      }),
      verify: (changed) =>
        verifyChangedAndPatch(this.snapshot.getAccount(input.id), changed, input.patch)
    });
  }

  deleteAccount(input: { id: string; expectedChanged: number }): Promise<WriteResult> {
    return this.runDeletion({
      entity: "account",
      id: input.id,
      expectedChanged: input.expectedChanged,
      getExisting: () => this.snapshot.getAccount(input.id),
      preflight: () =>
        this.snapshot.hasTransactionsForAccount(input.id)
          ? referenceConflict(
              "account",
              input.id,
              "Account is referenced by cached transactions; archive it or remove references before deleting."
            )
          : undefined,
      verifyDeleted: () => !this.snapshot.getAccount(input.id)
    });
  }

  createTag(input: Record<string, unknown>): Promise<WriteResult> {
    const id = this.randomId();
    return this.runMutation({
      entity: "tag",
      operation: "create",
      id,
      getExisting: () => this.snapshot.getTag(id),
      build: (changed) => ({
        tag: [buildCreateTag(this.buildCreateTagInput(input, id, changed))]
      }),
      verify: (changed) => verifyChanged(this.snapshot.getTag(id), changed),
      record: () => this.snapshot.getTag(id)
    });
  }

  updateTag(input: {
    id: string;
    expectedChanged: number;
    patch: Record<string, unknown>;
  }): Promise<WriteResult> {
    return this.runMutation({
      entity: "tag",
      operation: "update",
      id: input.id,
      expectedChanged: input.expectedChanged,
      getExisting: () => this.snapshot.getTag(input.id),
      build: (changed) => ({
        tag: [
          buildUpdateTag(this.snapshot.getTag(input.id)!, {
            changed,
            patch: input.patch
          })
        ]
      }),
      verify: (changed) =>
        verifyChangedAndPatch(this.snapshot.getTag(input.id), changed, input.patch)
    });
  }

  deleteTag(input: { id: string; expectedChanged: number }): Promise<WriteResult> {
    return this.runDeletion({
      entity: "tag",
      id: input.id,
      expectedChanged: input.expectedChanged,
      getExisting: () => this.snapshot.getTag(input.id),
      preflight: () =>
        this.snapshot.hasTransactionsForTag(input.id) || this.snapshot.hasChildTags(input.id)
          ? referenceConflict(
              "tag",
              input.id,
              "Tag is referenced by cached transactions or child tags; remove references before deleting."
            )
          : undefined,
      verifyDeleted: () => !this.snapshot.getTag(input.id)
    });
  }

  createMerchant(input: Record<string, unknown>): Promise<WriteResult> {
    const id = this.resolveId(input);
    return this.runMutation({
      entity: "merchant",
      operation: "create",
      id,
      getExisting: () => this.snapshot.getMerchant(id),
      build: (changed) => ({
        merchant: [
          buildCreateMerchant(this.withEntityDefaults(input, id, changed) as ZenMoneyMerchant)
        ]
      }),
      verify: (changed) => verifyChanged(this.snapshot.getMerchant(id), changed)
    });
  }

  updateMerchant(input: {
    id: string;
    expectedChanged: number;
    patch: Record<string, unknown>;
  }): Promise<WriteResult> {
    return this.runMutation({
      entity: "merchant",
      operation: "update",
      id: input.id,
      expectedChanged: input.expectedChanged,
      getExisting: () => this.snapshot.getMerchant(input.id),
      build: (changed) => ({
        merchant: [
          buildUpdateMerchant(this.snapshot.getMerchant(input.id)!, {
            changed,
            patch: input.patch
          })
        ]
      }),
      verify: (changed) =>
        verifyChangedAndPatch(this.snapshot.getMerchant(input.id), changed, input.patch)
    });
  }

  deleteMerchant(input: { id: string; expectedChanged: number }): Promise<WriteResult> {
    return this.runDeletion({
      entity: "merchant",
      id: input.id,
      expectedChanged: input.expectedChanged,
      getExisting: () => this.snapshot.getMerchant(input.id),
      preflight: () =>
        this.snapshot.hasTransactionsForMerchant(input.id) ||
        this.snapshot.hasRemindersForMerchant(input.id)
          ? referenceConflict(
              "merchant",
              input.id,
              "Merchant is referenced by cached transactions or reminders; remove references before deleting."
            )
          : undefined,
      verifyDeleted: () => !this.snapshot.getMerchant(input.id)
    });
  }

  createReminder(input: Record<string, unknown>): Promise<WriteResult> {
    const id = this.resolveId(input);
    return this.runMutation({
      entity: "reminder",
      operation: "create",
      id,
      getExisting: () => this.snapshot.getReminder(id),
      build: (changed) => ({
        reminder: [
          buildCreateReminder(
            this.validateReminderFields(
              this.withEntityDefaults(input, id, changed)
            ) as ZenMoneyReminder
          )
        ]
      }),
      verify: (changed) => verifyChanged(this.snapshot.getReminder(id), changed)
    });
  }

  updateReminder(input: {
    id: string;
    expectedChanged: number;
    patch: Record<string, unknown>;
  }): Promise<WriteResult> {
    return this.runMutation({
      entity: "reminder",
      operation: "update",
      id: input.id,
      expectedChanged: input.expectedChanged,
      getExisting: () => this.snapshot.getReminder(input.id),
      build: (changed) => ({
        reminder: [
          buildUpdateReminder(this.snapshot.getReminder(input.id)!, {
            changed,
            patch: this.validateReminderFields(input.patch)
          })
        ]
      }),
      verify: (changed) =>
        verifyChangedAndPatch(this.snapshot.getReminder(input.id), changed, input.patch)
    });
  }

  deleteReminder(input: { id: string; expectedChanged: number }): Promise<WriteResult> {
    return this.runDeletion({
      entity: "reminder",
      id: input.id,
      expectedChanged: input.expectedChanged,
      getExisting: () => this.snapshot.getReminder(input.id),
      verifyDeleted: () => !this.snapshot.getReminder(input.id)
    });
  }

  createReminderMarker(input: Record<string, unknown>): Promise<WriteResult> {
    const id = this.resolveId(input);
    return this.runMutation({
      entity: "reminderMarker",
      operation: "create",
      id,
      getExisting: () => this.snapshot.getReminderMarker(id),
      build: (changed) => ({
        reminderMarker: [
          buildCreateReminderMarker(
            this.validateReminderMarkerFields(
              this.withEntityDefaults(input, id, changed)
            ) as ZenMoneyReminderMarker
          )
        ]
      }),
      verify: (changed) => verifyChanged(this.snapshot.getReminderMarker(id), changed)
    });
  }

  updateReminderMarker(input: {
    id: string;
    expectedChanged: number;
    patch: Record<string, unknown>;
  }): Promise<WriteResult> {
    return this.runMutation({
      entity: "reminderMarker",
      operation: "update",
      id: input.id,
      expectedChanged: input.expectedChanged,
      getExisting: () => this.snapshot.getReminderMarker(input.id),
      isDeleted: (entity) => entity.state === "deleted",
      build: (changed) => ({
        reminderMarker: [
          buildUpdateReminderMarker(this.snapshot.getReminderMarker(input.id)!, {
            changed,
            patch: this.validateReminderMarkerFields(input.patch)
          })
        ]
      }),
      verify: (changed) =>
        verifyChangedAndPatch(this.snapshot.getReminderMarker(input.id), changed, input.patch)
    });
  }

  deleteReminderMarker(input: { id: string; expectedChanged: number }): Promise<WriteResult> {
    return this.runMutation({
      entity: "reminderMarker",
      operation: "delete",
      id: input.id,
      expectedChanged: input.expectedChanged,
      getExisting: () => this.snapshot.getReminderMarker(input.id),
      isDeleted: (entity) => entity.state === "deleted",
      build: (changed) => ({
        reminderMarker: [
          buildUpdateReminderMarker(this.snapshot.getReminderMarker(input.id)!, {
            changed,
            patch: { state: "deleted" }
          })
        ]
      }),
      verify: (changed) => {
        const marker = this.snapshot.getReminderMarker(input.id);
        return marker?.state === "deleted" ? verifyChanged(marker, changed) : { ok: false };
      }
    });
  }

  private runDeletion(input: {
    entity: WriteEntityType;
    id: string;
    expectedChanged: number;
    getExisting: () => ExistingEntity | undefined;
    preflight?: () => ConflictWriteResult | undefined;
    verifyDeleted: () => boolean;
  }): Promise<WriteResult> {
    return this.runMutation({
      entity: input.entity,
      operation: "delete",
      id: input.id,
      expectedChanged: input.expectedChanged,
      getExisting: input.getExisting,
      preflight: input.preflight,
      build: (changed) => ({
        deletion: [
          buildDeleteRecord(
            input.entity,
            input.id,
            changed,
            this.snapshot.getPrimaryUser()?.id
          )
        ]
      }),
      verify: (changed) => (input.verifyDeleted() ? { ok: true, snapshotChanged: changed } : { ok: false })
    });
  }

  private runMutation(input: MutationSpec): Promise<WriteResult> {
    return this.operationQueue.run(async () => {
      if (!this.snapshot.getStatus().initialized) {
        return conflictWriteResult({
          code: "cache_not_initialized",
          entity: input.entity,
          id: input.id,
          message: "ZenMoney cache is not initialized; run zenmoney_sync before writing."
        });
      }

      await this.syncService.syncForWrite({ full: false });

      const serverTimestampBefore = this.snapshot.serverTimestamp ?? 0;
      const changed = this.currentTimestamp();
      const conflict = this.preflightConflict(input);
      if (conflict) {
        return conflict;
      }

      let diff: Partial<ZenMoneyDiff>;
      try {
        diff = input.build(changed);
      } catch (error) {
        return conflictWriteResult({
          code: "validation_failed",
          entity: input.entity,
          id: input.id,
          message: error instanceof Error ? error.message : "Write input validation failed."
        });
      }

      const response = await this.client.diff({
        currentClientTimestamp: changed,
        serverTimestamp: serverTimestampBefore,
        ...diff
      });
      this.snapshot.mergeDiff(response, this.now());

      const verification = input.verify(changed);
      if (!verification.ok) {
        if (verification.code === "remote_won") {
          return conflictWriteResult({
            code: "remote_won",
            entity: input.entity,
            id: input.id,
            ...(verification.actualChanged === undefined
              ? {}
              : { actualChanged: verification.actualChanged }),
            message:
              verification.message ??
              "Remote version won; reload the entity before retrying."
          });
        }

        return writeVerificationFailed(input.entity, input.id);
      }

      const record = input.record?.();
      return appliedWriteResult({
        entity: input.entity,
        id: input.id,
        operation: input.operation,
        serverTimestampBefore,
        serverTimestampAfter: this.snapshot.serverTimestamp ?? serverTimestampBefore,
        sentChanged: changed,
        ...(verification.snapshotChanged === undefined
          ? {}
          : { snapshotChanged: verification.snapshotChanged }),
        ...(record === undefined ? {} : { record })
      });
    });
  }

  private preflightConflict(input: MutationSpec): ConflictWriteResult | undefined {
    if (input.operation !== "create" && !isValidExpectedChanged(input.expectedChanged)) {
      return conflictWriteResult({
        code: "expected_changed_mismatch",
        entity: input.entity,
        id: input.id,
        message: "expectedChanged is required for update and delete operations."
      });
    }

    if (input.operation === "create") {
      const existing = input.getExisting?.();
      if (existing && existing.deleted !== true && input.isDeleted?.(existing) !== true) {
        return conflictWriteResult({
          code: "expected_changed_mismatch",
          entity: input.entity,
          id: input.id,
          ...(asNumber(existing.changed) === undefined
            ? {}
            : { actualChanged: asNumber(existing.changed) }),
          message: "Entity already exists; reload it and use update with expectedChanged."
        });
      }
    }

    if (input.expectedChanged !== undefined) {
      const existing = input.getExisting?.();
      if (!existing || input.isDeleted?.(existing) === true || existing.deleted === true) {
        return conflictWriteResult({
          code: "deleted_remotely",
          entity: input.entity,
          id: input.id,
          expectedChanged: input.expectedChanged,
          message: "Entity was deleted remotely; reload before retrying."
        });
      }

      const actualChanged = asNumber(existing.changed);
      if (actualChanged !== input.expectedChanged) {
        return conflictWriteResult({
          code: "pre_sync_conflict",
          entity: input.entity,
          id: input.id,
          expectedChanged: input.expectedChanged,
          ...(actualChanged === undefined ? {} : { actualChanged }),
          message: "Entity changed remotely; reload it before retrying."
        });
      }
    }

    return input.preflight?.();
  }

  private resolveId(input: Record<string, unknown>): string {
    return typeof input.id === "string" && input.id ? input.id : this.randomId();
  }

  private withEntityDefaults(
    input: Record<string, unknown>,
    id: string,
    changed: number
  ): Record<string, unknown> {
    return {
      ...("user" in input ? {} : { user: this.snapshot.getPrimaryUser()?.id }),
      ...input,
      id,
      changed
    };
  }

  private currentTimestamp(): number {
    return Math.floor(this.now().getTime() / 1000);
  }

  private buildCreateTagInput(
    input: Record<string, unknown>,
    id: string,
    changed: number
  ): ZenMoneyTag {
    const title = normalizeRequiredTitle(input.title);
    const parent = this.optionalTagReference(input.parent);

    return {
      id,
      changed,
      ...(this.snapshot.getPrimaryUser()?.id === undefined
        ? {}
        : { user: this.snapshot.getPrimaryUser()?.id }),
      title,
      ...(parent === undefined ? {} : { parent }),
      ...optionalStringOrNullField(input, "icon"),
      ...optionalStringOrNullField(input, "color"),
      ...optionalStringOrNullField(input, "picture"),
      ...optionalBooleanField(input, "budgetIncome"),
      ...optionalBooleanField(input, "budgetOutcome"),
      ...optionalBooleanOrNullField(input, "required"),
      ...optionalBooleanField(input, "showIncome"),
      ...optionalBooleanField(input, "showOutcome")
    };
  }

  private validateExpenseFields<T extends CreateExpenseInput>(input: T): T {
    this.validateDate(input.date);
    validateAmount("amount", input.amount);
    this.requireAccountReference(input.accountId);
    this.requireTagReferences(input.tagIds);
    this.requireMerchantReference(input.merchantId);
    return input;
  }

  private validateTransferFields<T extends CreateTransferInput>(input: T): T {
    this.validateDate(input.date);
    validateAmount("outcomeAmount", input.outcomeAmount);
    validateAmount("incomeAmount", input.incomeAmount);
    this.requireAccountReference(input.fromAccountId);
    this.requireAccountReference(input.toAccountId);
    return input;
  }

  private validateTransactionFields<T extends Record<string, unknown>>(input: T): T {
    this.validateDate(input.date);
    validateAmount("income", input.income);
    validateAmount("outcome", input.outcome);
    validateAmount("opIncome", input.opIncome);
    validateAmount("opOutcome", input.opOutcome);
    this.requireAccountReference(input.incomeAccount);
    this.requireAccountReference(input.outcomeAccount);
    this.requireTagReferences(input.tag);
    this.requireMerchantReference(input.merchant);
    this.requireReminderMarkerReference(input.reminderMarker);
    return input;
  }

  private validateReminderFields<T extends Record<string, unknown>>(input: T): T {
    this.validateDate(input.startDate);
    this.validateDate(input.endDate);
    validateAmount("income", input.income);
    validateAmount("outcome", input.outcome);
    this.requireAccountReference(input.incomeAccount);
    this.requireAccountReference(input.outcomeAccount);
    this.requireTagReferences(input.tag);
    this.requireMerchantReference(input.merchant);
    return input;
  }

  private validateReminderMarkerFields<T extends Record<string, unknown>>(input: T): T {
    this.validateDate(input.date);
    validateAmount("income", input.income);
    validateAmount("outcome", input.outcome);
    this.requireAccountReference(input.incomeAccount);
    this.requireAccountReference(input.outcomeAccount);
    this.requireTagReferences(input.tag);
    this.requireMerchantReference(input.merchant);
    this.requireReminderReference(input.reminder);
    return input;
  }

  private validateDate(value: unknown): void {
    if (value === undefined || value === null) {
      return;
    }

    if (typeof value !== "string" || !isValidIsoDate(value)) {
      throw new Error(`Invalid date: ${String(value)}`);
    }
  }

  private requireAccountReference(value: unknown): void {
    if (typeof value === "string" && !this.snapshot.getAccount(value)) {
      throw new Error(`Account not found: ${value}`);
    }
  }

  private requireTagReferences(value: unknown): void {
    if (!Array.isArray(value)) {
      return;
    }

    for (const id of value) {
      if (typeof id === "string" && !this.snapshot.getTag(id)) {
        throw new Error(`Tag not found: ${id}`);
      }
    }
  }

  private requireMerchantReference(value: unknown): void {
    if (typeof value === "string" && !this.snapshot.getMerchant(value)) {
      throw new Error(`Merchant not found: ${value}`);
    }
  }

  private requireReminderReference(value: unknown): void {
    if (typeof value === "string" && !this.snapshot.getReminder(value)) {
      throw new Error(`Reminder not found: ${value}`);
    }
  }

  private requireReminderMarkerReference(value: unknown): void {
    if (typeof value === "string" && !this.snapshot.getReminderMarker(value)) {
      throw new Error(`Reminder marker not found: ${value}`);
    }
  }

  private optionalTagReference(value: unknown): string | null | undefined {
    if (value === undefined) {
      return undefined;
    }

    if (value === null) {
      return null;
    }

    if (typeof value === "string") {
      if (!this.snapshot.getTag(value)) {
        throw new Error(`Tag not found: ${value}`);
      }

      return value;
    }

    return undefined;
  }
}

function verifyChanged(
  entity: (ZenMoneyEntity & { id: string }) | undefined,
  changed: number
): VerificationOutcome {
  if (!entity) {
    return { ok: false };
  }

  const actualChanged = asNumber(entity.changed);
  if (actualChanged === changed) {
    return { ok: true, snapshotChanged: actualChanged };
  }

  if (actualChanged !== undefined && actualChanged > changed) {
    return {
      ok: false,
      code: "remote_won",
      actualChanged,
      message: "Remote version won; reload the entity before retrying."
    };
  }

  return { ok: false };
}

function verifyChangedAndPatch(
  entity: (ZenMoneyEntity & { id: string }) | undefined,
  changed: number,
  patch: Record<string, unknown>
): VerificationOutcome {
  const changedVerification = verifyChanged(entity, changed);
  if (!changedVerification.ok) {
    return changedVerification;
  }

  return entity && matchesPatch(entity, patch) ? changedVerification : { ok: false };
}

function matchesPatch(entity: Record<string, unknown>, patch: Record<string, unknown>): boolean {
  return Object.entries(patch).every(([key, value]) => sameJsonValue(entity[key], value));
}

function sameJsonValue(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

function asNumber(value: unknown): number | undefined {
  return typeof value === "number" ? value : undefined;
}

function isValidExpectedChanged(value: unknown): value is number {
  return Number.isInteger(value) && Number(value) >= 0;
}

function validateAmount(name: string, value: unknown): void {
  if (typeof value === "number" && value < 0) {
    throw new Error(`Amount must be nonnegative: ${name}`);
  }
}

function isValidIsoDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) {
    return false;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function normalizeRequiredTitle(value: unknown): string {
  if (typeof value !== "string") {
    throw new Error("title must not be empty");
  }

  const title = value.trim();
  if (!title) {
    throw new Error("title must not be empty");
  }

  return title;
}

function optionalStringOrNullField(
  input: Record<string, unknown>,
  field: string
): Record<string, string | null> {
  const value = input[field];
  return typeof value === "string" || value === null ? { [field]: value } : {};
}

function optionalBooleanField(
  input: Record<string, unknown>,
  field: string
): Record<string, boolean> {
  const value = input[field];
  return typeof value === "boolean" ? { [field]: value } : {};
}

function optionalBooleanOrNullField(
  input: Record<string, unknown>,
  field: string
): Record<string, boolean | null> {
  const value = input[field];
  return typeof value === "boolean" || value === null ? { [field]: value } : {};
}

function referenceConflict(
  entity: WriteEntityType,
  id: string,
  message: string
): ConflictWriteResult {
  return conflictWriteResult({
    code: "reference_conflict",
    entity,
    id,
    message
  });
}
