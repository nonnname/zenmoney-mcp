import { ZenMoneyApiError } from "./client.js";
import type { SnapshotStatus, ZenMoneySnapshot } from "./snapshot.js";
import type { ZenMoneyDiff } from "./types.js";

export type DiffClient = {
  diff(request: Partial<ZenMoneyDiff> & { serverTimestamp: number }): Promise<ZenMoneyDiff>;
};

export type OperationQueueLike = {
  run<T>(operation: () => Promise<T> | T): Promise<T>;
};

export type ZenMoneySyncServiceOptions = {
  client: DiffClient;
  snapshot: ZenMoneySnapshot;
  syncOnStart: boolean;
  now?: () => Date;
  operationQueue?: OperationQueueLike;
};

export class ZenMoneySyncService {
  private readonly client: DiffClient;
  private readonly snapshot: ZenMoneySnapshot;
  private readonly shouldSyncOnStart: boolean;
  private readonly now: () => Date;
  private readonly operationQueue?: OperationQueueLike;

  constructor(options: ZenMoneySyncServiceOptions) {
    this.client = options.client;
    this.snapshot = options.snapshot;
    this.shouldSyncOnStart = options.syncOnStart;
    this.now = options.now ?? (() => new Date());
    this.operationQueue = options.operationQueue;
  }

  getStatus(): SnapshotStatus {
    return this.snapshot.getStatus();
  }

  async sync(options: { full?: boolean } = {}): Promise<SnapshotStatus> {
    if (this.operationQueue) {
      return this.operationQueue.run(() => this.syncNow(options));
    }

    return this.syncNow(options);
  }

  async syncForWrite(options: { full?: boolean } = {}): Promise<SnapshotStatus> {
    return this.syncNow(options);
  }

  private async syncNow(options: { full?: boolean } = {}): Promise<SnapshotStatus> {
    const request = {
      currentClientTimestamp: Math.floor(this.now().getTime() / 1000),
      serverTimestamp: options.full ? 0 : this.snapshot.serverTimestamp ?? 0
    };

    try {
      const diff = await this.client.diff(request);
      return this.snapshot.mergeDiff(diff, this.now());
    } catch (error) {
      const sanitized = sanitizeSyncError(error);
      this.snapshot.markSyncError(sanitized.message);
      throw sanitized;
    }
  }

  async syncOnStart(): Promise<SnapshotStatus> {
    if (!this.shouldSyncOnStart) {
      return this.snapshot.getStatus();
    }

    try {
      return await this.sync({ full: true });
    } catch (error) {
      const sanitized = sanitizeSyncError(error);
      this.snapshot.markSyncError(sanitized.message);
      return this.snapshot.getStatus();
    }
  }
}

function sanitizeSyncError(error: unknown): ZenMoneyApiError {
  if (error instanceof ZenMoneyApiError) {
    return error;
  }

  return new ZenMoneyApiError("ZenMoney API request failed", undefined, error);
}
