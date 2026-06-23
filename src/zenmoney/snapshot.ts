import type {
  ZenMoneyAccount,
  ZenMoneyBudget,
  ZenMoneyCompany,
  ZenMoneyDeletion,
  ZenMoneyDiff,
  ZenMoneyEntity,
  ZenMoneyInstrument,
  ZenMoneyMerchant,
  ZenMoneyReminder,
  ZenMoneyReminderMarker,
  ZenMoneyTag,
  ZenMoneyTransaction,
  ZenMoneyUser
} from "./types.js";

export type SnapshotOptions = {
  defaultResultLimit: number;
  maxResultLimit: number;
};

export type TransactionFilters = {
  dateFrom?: string;
  dateTo?: string;
  accountId?: string;
  tagId?: string;
  merchantId?: string;
  payee?: string;
  includeDeleted?: boolean;
  limit?: number;
};

export type BudgetFilters = {
  month?: string;
  tagId?: string | null;
  userId?: number;
};

export type BudgetLookup = {
  month: string;
  tagId: string | null;
  userId?: number;
};

export type OutcomeSpendingQuery = {
  dateFrom: string;
  dateTo: string;
  tagIds: string[];
};

export type OutcomeSpending = {
  spent: number;
  transactionCount: number;
};

export type SnapshotStatus = {
  initialized: boolean;
  serverTimestamp?: number;
  lastSyncAt: string | null;
  lastSyncError: string | null;
  counts: {
    accounts: number;
    transactions: number;
    tags: number;
    merchants: number;
    budgets: number;
  };
};

export class ZenMoneySnapshot {
  private readonly accounts = new Map<string, ZenMoneyAccount>();
  private readonly transactions = new Map<string, ZenMoneyTransaction>();
  private readonly tags = new Map<string, ZenMoneyTag>();
  private readonly merchants = new Map<string, ZenMoneyMerchant>();
  private readonly budgets = new Map<string, ZenMoneyBudget>();
  private readonly instruments = new Map<string, ZenMoneyInstrument>();
  private readonly companies = new Map<string, ZenMoneyCompany>();
  private readonly users = new Map<string, ZenMoneyUser>();
  private readonly reminders = new Map<string, ZenMoneyReminder>();
  private readonly reminderMarkers = new Map<string, ZenMoneyReminderMarker>();
  private readonly entities = new Map<string, Map<string, ZenMoneyEntity>>();
  private initialized = false;
  private serverTimestampValue: number | undefined;
  private lastSyncAtValue: string | null = null;
  private lastSyncErrorValue: string | null = null;

  constructor(private readonly options: SnapshotOptions) {}

  mergeDiff(diff: ZenMoneyDiff, syncedAt = new Date()): SnapshotStatus {
    this.mergeEntityArray(this.accounts, diff.account);
    this.mergeEntityArray(this.transactions, diff.transaction);
    this.mergeEntityArray(this.tags, diff.tag);
    this.mergeEntityArray(this.merchants, diff.merchant);
    this.mergeBudgets(diff.budget);
    this.mergeEntityArray(this.instruments, diff.instrument);
    this.mergeEntityArray(this.companies, diff.company);
    this.mergeEntityArray(this.users, diff.user);
    this.mergeEntityArray(this.reminders, diff.reminder);
    this.mergeEntityArray(this.reminderMarkers, diff.reminderMarker);
    this.applyDeletions(diff.deletion);

    this.initialized = true;
    this.serverTimestampValue = diff.serverTimestamp;
    this.lastSyncAtValue = syncedAt.toISOString();
    this.lastSyncErrorValue = null;

    return this.getStatus();
  }

  markSyncError(message: string): SnapshotStatus {
    this.lastSyncErrorValue = message;
    return this.getStatus();
  }

  get serverTimestamp(): number | undefined {
    return this.serverTimestampValue;
  }

  getStatus(): SnapshotStatus {
    return {
      initialized: this.initialized,
      serverTimestamp: this.serverTimestampValue,
      lastSyncAt: this.lastSyncAtValue,
      lastSyncError: this.lastSyncErrorValue,
      counts: {
        accounts: this.accounts.size,
        transactions: this.transactions.size,
        tags: this.tags.size,
        merchants: this.merchants.size,
        budgets: this.budgets.size
      }
    };
  }

  listAccounts(options: { includeArchived?: boolean } = {}): ZenMoneyAccount[] {
    return Array.from(this.accounts.values()).filter(
      (account) => options.includeArchived || !account.archive
    );
  }

  getAccount(id: string): ZenMoneyAccount | undefined {
    return this.accounts.get(id);
  }

  getInstrument(id: number): ZenMoneyInstrument | undefined {
    return this.instruments.get(String(id));
  }

  getCompany(id: number): ZenMoneyCompany | undefined {
    return this.companies.get(String(id));
  }

  getUser(id: number): ZenMoneyUser | undefined {
    return this.users.get(String(id));
  }

  getPrimaryUser(): ZenMoneyUser | undefined {
    const users = Array.from(this.users.values());
    return users.find((user) => user.parent === null) ?? users[0];
  }

  listTransactions(filters: TransactionFilters = {}): ZenMoneyTransaction[] {
    const limit = this.normalizeLimit(filters.limit);
    return Array.from(this.transactions.values())
      .filter((transaction) => matchesTransaction(transaction, filters))
      .sort(compareTransactionsDesc)
      .slice(0, limit);
  }

  getTransaction(id: string): ZenMoneyTransaction | undefined {
    return this.transactions.get(id);
  }

  listTags(options: { includeArchived?: boolean } = {}): ZenMoneyTag[] {
    return Array.from(this.tags.values()).filter(
      (tag) => options.includeArchived || !tag.archive
    );
  }

  getTag(id: string): ZenMoneyTag | undefined {
    return this.tags.get(id);
  }

  listMerchants(options: { query?: string; limit?: number } = {}): ZenMoneyMerchant[] {
    const query = options.query?.trim().toLowerCase();
    return Array.from(this.merchants.values())
      .filter((merchant) => !query || String(merchant.title ?? "").toLowerCase().includes(query))
      .slice(0, this.normalizeLimit(options.limit));
  }

  getMerchant(id: string): ZenMoneyMerchant | undefined {
    return this.merchants.get(id);
  }

  listBudgets(options: BudgetFilters = {}): ZenMoneyBudget[] {
    return Array.from(this.budgets.values()).filter(
      (budget) =>
        (!options.month || budget.date?.startsWith(options.month)) &&
        (options.tagId === undefined || budget.tag === options.tagId) &&
        (options.userId === undefined || budget.user === options.userId)
    );
  }

  getBudget(options: BudgetLookup): ZenMoneyBudget | undefined {
    return this.listBudgets(options)[0];
  }

  listChildTags(parentId: string): ZenMoneyTag[] {
    return Array.from(this.tags.values()).filter((tag) => tag.parent === parentId);
  }

  sumOutcomeSpending(query: OutcomeSpendingQuery): OutcomeSpending {
    const tagIds = new Set(query.tagIds);
    let spent = 0;
    let transactionCount = 0;

    for (const transaction of this.transactions.values()) {
      if (!matchesBudgetSpendingTransaction(transaction, query, tagIds)) {
        continue;
      }

      spent += Number(transaction.outcome ?? 0);
      transactionCount += 1;
    }

    return { spent, transactionCount };
  }

  getReminder(id: string): ZenMoneyReminder | undefined {
    return this.reminders.get(id);
  }

  getReminderMarker(id: string): ZenMoneyReminderMarker | undefined {
    return this.reminderMarkers.get(id);
  }

  hasTransactionsForAccount(id: string): boolean {
    return Array.from(this.transactions.values()).some(
      (transaction) =>
        !transaction.deleted &&
        (transaction.incomeAccount === id || transaction.outcomeAccount === id)
    );
  }

  hasTransactionsForTag(id: string): boolean {
    return Array.from(this.transactions.values()).some(
      (transaction) => !transaction.deleted && (transaction.tag ?? []).includes(id)
    );
  }

  hasChildTags(id: string): boolean {
    return Array.from(this.tags.values()).some((tag) => tag.parent === id);
  }

  hasTransactionsForMerchant(id: string): boolean {
    return Array.from(this.transactions.values()).some(
      (transaction) => !transaction.deleted && transaction.merchant === id
    );
  }

  hasRemindersForMerchant(id: string): boolean {
    return Array.from(this.reminders.values()).some((reminder) => reminder.merchant === id);
  }

  private mergeEntityArray<T extends ZenMoneyEntity>(
    target: Map<string, T>,
    entities: T[] | undefined
  ): void {
    for (const entity of entities ?? []) {
      if (entity.id === undefined || entity.id === null) {
        continue;
      }

      target.set(String(entity.id), entity);
    }
  }

  private mergeBudgets(budgets: ZenMoneyBudget[] | undefined): void {
    for (const budget of budgets ?? []) {
      this.budgets.set(budgetKey(budget), budget);
    }
  }

  private mergeGeneric(name: string, entities: ZenMoneyEntity[] | undefined): void {
    if (!entities?.length) {
      return;
    }

    const target = this.entities.get(name) ?? new Map<string, ZenMoneyEntity>();
    this.mergeEntityArray(target, entities);
    this.entities.set(name, target);
  }

  private applyDeletions(deletions: ZenMoneyDeletion[] | undefined): void {
    for (const deletion of deletions ?? []) {
      const id = String(deletion.id);
      switch (deletion.object) {
        case "account":
          this.accounts.delete(id);
          break;
        case "transaction":
          this.transactions.delete(id);
          break;
        case "tag":
          this.tags.delete(id);
          break;
        case "merchant":
          this.merchants.delete(id);
          break;
        case "budget":
          this.budgets.delete(id);
          break;
        case "instrument":
          this.instruments.delete(id);
          break;
        case "company":
          this.companies.delete(id);
          break;
        case "user":
          this.users.delete(id);
          break;
        case "reminder":
          this.reminders.delete(id);
          break;
        case "reminderMarker":
          this.reminderMarkers.delete(id);
          break;
        default:
          this.entities.get(deletion.object)?.delete(id);
      }
    }
  }

  private normalizeLimit(limit: number | undefined): number {
    const requested = limit === undefined ? this.options.defaultResultLimit : Math.floor(limit);
    return Math.max(0, Math.min(requested, this.options.maxResultLimit));
  }
}

function matchesTransaction(
  transaction: ZenMoneyTransaction,
  filters: TransactionFilters
): boolean {
  if (!filters.includeDeleted && transaction.deleted) {
    return false;
  }

  if (filters.dateFrom && (!transaction.date || transaction.date < filters.dateFrom)) {
    return false;
  }

  if (filters.dateTo && (!transaction.date || transaction.date > filters.dateTo)) {
    return false;
  }

  if (
    filters.accountId &&
    transaction.incomeAccount !== filters.accountId &&
    transaction.outcomeAccount !== filters.accountId
  ) {
    return false;
  }

  if (filters.tagId && !(transaction.tag ?? []).includes(filters.tagId)) {
    return false;
  }

  if (filters.merchantId && transaction.merchant !== filters.merchantId) {
    return false;
  }

  if (
    filters.payee &&
    !String(transaction.payee ?? "").toLowerCase().includes(filters.payee.toLowerCase())
  ) {
    return false;
  }

  return true;
}

function matchesBudgetSpendingTransaction(
  transaction: ZenMoneyTransaction,
  query: OutcomeSpendingQuery,
  tagIds: Set<string>
): boolean {
  if (transaction.deleted) {
    return false;
  }

  if (!transaction.date || transaction.date < query.dateFrom || transaction.date > query.dateTo) {
    return false;
  }

  return (transaction.tag ?? []).some((tagId) => tagIds.has(tagId));
}

function compareTransactionsDesc(
  left: ZenMoneyTransaction,
  right: ZenMoneyTransaction
): number {
  const dateCompare = String(right.date ?? "").localeCompare(String(left.date ?? ""));
  if (dateCompare !== 0) {
    return dateCompare;
  }

  return Number(right.changed ?? 0) - Number(left.changed ?? 0);
}

function budgetKey(budget: ZenMoneyBudget): string {
  const tag = budget.tag === null ? "<null>" : String(budget.tag ?? "");
  return `${budget.user ?? ""}:${budget.date ?? ""}:${tag}`;
}
