export type WriteEntityType =
  | "transaction"
  | "account"
  | "tag"
  | "merchant"
  | "reminder"
  | "reminderMarker";

export type WriteOperation = "create" | "update" | "delete";

export type WriteConflictCode =
  | "pre_sync_conflict"
  | "expected_changed_mismatch"
  | "deleted_remotely"
  | "remote_won"
  | "verification_failed"
  | "reference_conflict"
  | "cache_not_initialized"
  | "validation_failed";

export type AppliedWriteResult = {
  status: "applied";
  entity: WriteEntityType;
  id: string;
  operation: WriteOperation;
  serverTimestampBefore: number;
  serverTimestampAfter: number;
  sentChanged: number;
  snapshotChanged?: number;
  record?: unknown;
};

export type ConflictWriteResult = {
  status: "conflict";
  code: WriteConflictCode;
  entity: WriteEntityType;
  id?: string;
  expectedChanged?: number;
  actualChanged?: number;
  message: string;
};

export type WriteResult = AppliedWriteResult | ConflictWriteResult;

export function appliedWriteResult(
  result: Omit<AppliedWriteResult, "status">
): AppliedWriteResult {
  return {
    status: "applied",
    ...result
  };
}

export function conflictWriteResult(
  result: Omit<ConflictWriteResult, "status">
): ConflictWriteResult {
  return {
    status: "conflict",
    ...result
  };
}

export function writeVerificationFailed(
  entity: WriteEntityType,
  id: string
): ConflictWriteResult {
  return conflictWriteResult({
    code: "verification_failed",
    entity,
    id,
    message: `Write response did not confirm the requested ${entity} change; run a full sync before retrying.`
  });
}
