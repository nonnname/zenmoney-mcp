# ZenMoney MCP Write Tools Design

## Goal

Add optional write capabilities to the ZenMoney MCP server while keeping the default server mode read-only.

Write tools must be available only after explicit runtime opt-in through either an environment variable or a launch argument. The public MCP surface should be clear and entity-specific, while all conflict handling, synchronization, diff submission, and snapshot updates should be centralized in one internal write pipeline.

## Scope

In scope:

- Explicit opt-in for write tools.
- Entity-specific MCP create/update/delete tools for user-editable ZenMoney entities except budgets.
- Transaction convenience tools for common financial operations.
- Optimistic locking through `expectedChanged`.
- Serialized sync/write execution to avoid stale `serverTimestamp` races.
- Pre-write incremental synchronization.
- Post-write merge and verification against the in-memory snapshot.
- Sanitized write errors and structured JSON tool results.
- Tests for write registration, diff payloads, synchronization conflicts, and post-write verification.

Out of scope:

- Budget write support.
- Automatic conflict resolution or merge of competing edits.
- Durable write queue or pending local mutations.
- Persistent disk cache.
- OAuth browser flow.
- Multi-user server mode.
- Batch editing many unrelated entities in one MCP tool call.

## API Basis

ZenMoney uses `/v8/diff/` for both synchronization and writes.

The client sends:

- `currentClientTimestamp`: current client Unix timestamp.
- `serverTimestamp`: last server timestamp from the previous diff response.
- changed user entity arrays such as `transaction`, `account`, `tag`, `merchant`, `reminder`, and `reminderMarker`.
- optional `deletion` records for permanent deletion.

The server compares the incoming entity `changed` timestamp with the server-side entity version. If the server version is newer, the server does not apply the client version. The response returns server-side changes since the submitted `serverTimestamp`.

This means an HTTP success is not enough to prove a write succeeded. The MCP server must merge the diff response into the local snapshot and verify the resulting entity state.

## Opt-In Model

Default behavior remains read-only.

Configuration:

- `ZENMONEY_ENABLE_WRITE_TOOLS`: optional boolean, defaults to `false`.
- `--enable-write-tools`: launch argument that enables the same capability.

Either opt-in enables write tools. If both are present, `true` from either source enables the tools. Invalid boolean values should fail configuration loading with a clear error.

When write tools are disabled:

- write tools are not registered with MCP at all.
- read-only tools and resources continue to behave as they do today.
- `zenmoney_cache_status` includes `writeToolsEnabled: false`.

When write tools are enabled:

- read-only tools are still registered.
- write tools are registered after read tools.
- `zenmoney_cache_status` includes `writeToolsEnabled: true`.

The token does not become a write opt-in. A token is necessary for API calls, but not sufficient to expose write tools.

## Public Tool Surface

Write tools are entity-specific. The public MCP API does not expose a generic raw diff tool.

### Transactions

- `zenmoney_create_transaction`
- `zenmoney_update_transaction`
- `zenmoney_delete_transaction`
- `zenmoney_create_expense`
- `zenmoney_create_income`
- `zenmoney_create_transfer`

The convenience tools are thin wrappers over the transaction builder and the same write service. They exist because agents and users naturally describe expenses, income, and transfers rather than raw transaction objects.

### Accounts

- `zenmoney_create_account`
- `zenmoney_update_account`
- `zenmoney_delete_account`

Account deletion is guarded. If the account appears in any cached non-deleted transaction, the tool returns an error and suggests archiving instead. Account archive/unarchive is an update operation.

### Tags

- `zenmoney_create_tag`
- `zenmoney_update_tag`
- `zenmoney_delete_tag`

Tag delete is guarded when cached non-deleted transactions or child tags reference the tag. The first implementation should prefer archive-like updates only if ZenMoney exposes a safe field for that entity; otherwise deletion should fail with an actionable message.

### Merchants

- `zenmoney_create_merchant`
- `zenmoney_update_merchant`
- `zenmoney_delete_merchant`

Merchant delete is guarded when cached non-deleted transactions or reminders reference the merchant.

### Reminders

- `zenmoney_create_reminder`
- `zenmoney_update_reminder`
- `zenmoney_delete_reminder`

Reminder delete uses a `deletion` record after `expectedChanged` validation.

### Reminder Markers

- `zenmoney_create_reminder_marker`
- `zenmoney_update_reminder_marker`
- `zenmoney_delete_reminder_marker`

Reminder marker delete should be semantic by default: update `state` to `"deleted"` when the marker exists and has a compatible state. Permanent `deletion` for reminder markers is not part of the first implementation unless real API behavior proves it is safer than state deletion.

### Budgets

No budget write tools are registered. Budgets remain read-only.

## Tool Contracts

Create tools do not accept `expectedChanged` because they create a new UUID.

Update and delete tools require:

- `id`: entity id.
- `expectedChanged`: the `changed` value observed by the caller before requesting the write.

Update tools also accept a `patch` object containing only allowed mutable fields for that entity.

Example update input:

```json
{
  "id": "transaction-id",
  "expectedChanged": 1719000000,
  "patch": {
    "comment": "updated",
    "tag": ["tag-id"]
  }
}
```

Delete input:

```json
{
  "id": "merchant-id",
  "expectedChanged": 1719000000
}
```

Tool results are JSON, not prose-only text. They should be easy for an MCP client to inspect.

Success result shape:

```json
{
  "status": "applied",
  "entity": "transaction",
  "id": "transaction-id",
  "operation": "update",
  "serverTimestampBefore": 100,
  "serverTimestampAfter": 101,
  "sentChanged": 1719000100,
  "snapshotChanged": 1719000100
}
```

Conflict result shape:

```json
{
  "status": "conflict",
  "code": "pre_sync_conflict",
  "entity": "transaction",
  "id": "transaction-id",
  "expectedChanged": 1719000000,
  "actualChanged": 1719000123,
  "message": "Entity changed remotely; reload it before retrying."
}
```

Tool handlers should return MCP `isError: true` for conflict, validation, API, and verification failures.

## Internal Modules

### `src/config.ts`

Add:

- `writeToolsEnabled: boolean`

Config parsing accepts both environment input and parsed launch arguments. The launch argument parsing should stay small and local: support `--enable-write-tools` and reject unknown arguments only if the project already treats unknown arguments as errors. Otherwise ignore unknown arguments to avoid breaking MCP launchers.

### `src/zenmoney/client.ts`

Keep the client transport-focused:

- `diff(request)`
- `suggest(request)`
- timeout support
- base URL override
- sanitized `ZenMoneyApiError`
- no mutation-specific business logic

### `src/zenmoney/snapshot.ts`

Extend the snapshot with direct getters and reference checks:

- `getAccount(id)`
- `getTag(id)`
- `getMerchant(id)`
- `getReminder(id)`
- `getReminderMarker(id)`
- `listTransactions(...)`
- reference helpers such as `hasTransactionsForAccount(id)` and `hasChildTags(id)`

Merge behavior remains canonical: all accepted server diff responses are applied through snapshot merge logic, not by manually pushing local objects into arrays.

The snapshot should preserve user-editable entities needed for write support:

- `account`
- `tag`
- `merchant`
- `reminder`
- `reminderMarker`
- `transaction`
- `user`
- `instrument`
- `company`

### `src/zenmoney/sync.ts`

`ZenMoneySyncService` remains responsible for read synchronization. It should expose a method the write service can call under the write mutex:

- incremental sync using current snapshot `serverTimestamp`
- full sync when requested by explicit read tool

### `src/zenmoney/write-service.ts`

The write service is the only module allowed to submit write diffs.

Responsibilities:

- serialize sync and write operations with one async mutex or promise queue.
- require initialized snapshot before writes.
- run incremental pre-sync.
- validate `expectedChanged`.
- build the outgoing `DiffRequest`.
- submit `/diff/`.
- merge the response into the snapshot.
- verify that the expected write outcome is now visible in snapshot.
- return structured success or conflict results.

### `src/zenmoney/write-builders.ts`

Entity-specific builders convert validated MCP inputs into complete ZenMoney entities or deletion records.

Builders must:

- fill `changed` with current Unix timestamp.
- fill `created` for new transactions.
- generate UUIDs for new user entities.
- preserve existing fields on updates unless the patch changes them.
- reject patches containing immutable or unsupported fields.
- validate references against the fresh snapshot after pre-sync.

### `src/zenmoney/conflicts.ts`

Define conflict codes and result builders:

- `pre_sync_conflict`
- `expected_changed_mismatch`
- `deleted_remotely`
- `remote_won`
- `verification_failed`
- `reference_conflict`

The code names should be stable because MCP clients may branch on them.

### `src/mcp/write-tools.ts`

Contains MCP tool registration and input schemas only. It delegates to write service methods and wraps results with existing JSON MCP formatting helpers.

## Write Pipeline

All write operations follow the same pipeline:

1. Confirm write tools are enabled by construction. Disabled write tools are not registered.
2. Enter the write queue.
3. Verify snapshot is initialized. If not, return `cache_not_initialized`.
4. For update/delete, read the pre-sync local entity for diagnostics.
5. Run incremental pre-sync with the current snapshot `serverTimestamp`.
6. Resolve entity ids and references against the fresh snapshot.
7. For update/delete, compare fresh `changed` to `expectedChanged`.
8. If they differ, return `pre_sync_conflict` and do not send a write diff.
9. Build the mutation diff with `changed=now`.
10. Submit `/diff/`.
11. Merge the response into the snapshot.
12. Verify the target entity state or deletion state.
13. Return structured JSON.
14. Leave the write queue.

The write queue also wraps manual sync so a manual `zenmoney_sync` cannot race with a write merge.

## Conflict Model

ZenMoney's server-side conflict behavior is based on each entity's `changed` timestamp. This server behavior is useful but not sufficient for safe MCP writes because a stale client can create a newer `changed` timestamp and overwrite remote edits.

The MCP server therefore treats `expectedChanged` as an optimistic-lock token.

### Pre-Sync Conflict

If the entity changed remotely before the write starts, the pre-sync updates the snapshot. The write service compares:

```ts
fresh.changed !== expectedChanged
```

When true, the service aborts before sending any mutation.

This is the primary conflict defense.

### Deleted Remotely

If pre-sync removes the target entity or marks it deleted, the service returns `deleted_remotely`. No write diff is sent.

### Remote Won After Submission

If the service sends a mutation but the merged response shows a target entity whose `changed` is newer than the sent mutation and whose fields do not match the expected outcome, the service returns `remote_won`.

This should be rare when pre-sync and `expectedChanged` are used, but it covers true concurrent edits between pre-sync and write submission.

### Verification Failed

If the service receives HTTP success but cannot prove the expected mutation is reflected in the snapshot after merging the response, it returns `verification_failed`.

The service must not report `applied` in this case. The caller should run a full sync before retrying.

### No Automatic Merge

The server does not automatically merge conflicting patches. Financial data is too sensitive for implicit conflict resolution. The caller must reload the fresh entity and submit a new update with the new `expectedChanged`.

## Deletion Semantics

ZenMoney supports `deletion` records for user entities. Some entities also support semantic deletion fields.

First implementation rules:

- `transaction`: default delete is soft delete by updating `deleted: true`.
- `reminderMarker`: default delete is semantic delete by updating `state: "deleted"`.
- `account`, `tag`, `merchant`, `reminder`: delete through `deletion` after guard checks.
- `budget`: no write support.

Permanent transaction deletion can be added later as a separate explicit tool or `permanent: true` option after real API smoke tests. It should not be the default.

## Transaction Builders

`zenmoney_create_expense`:

- one account
- `outcome=amount`
- `income=0`
- `incomeAccount=outcomeAccount=account.id`
- instruments from account instrument, falling back to user currency only if the account has no instrument.

`zenmoney_create_income`:

- one account
- `income=amount`
- `outcome=0`
- `incomeAccount=outcomeAccount=account.id`
- instruments from account instrument.

`zenmoney_create_transfer`:

- source and destination account.
- `outcomeAccount=source.id`
- `incomeAccount=destination.id`
- `outcomeInstrument=source.instrument`
- `incomeInstrument=destination.instrument`
- if instruments differ, require both `outcomeAmount` and `incomeAmount`.
- if instruments match, allow a single amount and use it for both sides.

Advanced operation-currency fields (`opIncome`, `opOutcome`, `opIncomeInstrument`, `opOutcomeInstrument`) should be accepted only in `zenmoney_create_transaction` and `zenmoney_update_transaction`, not in the simple convenience tools.

## Validation Rules

General:

- reject unknown patch fields.
- reject invalid dates before sending a diff.
- reject negative amounts.
- reject missing user for create.
- reject missing referenced account/tag/merchant/reminder ids.
- reject ambiguous name matches in convenience tools.

Names can be accepted by convenience tools for ergonomics, but canonical create/update/delete tools should prefer ids. If a convenience tool accepts a name and multiple entities match, it must return an ambiguity error listing candidate ids.

## Error Handling

Errors exposed to MCP clients must be actionable and sanitized.

Examples:

- missing token: `ZENMONEY_ACCESS_TOKEN is not set`
- unsynced cache: `ZenMoney cache is not initialized; run zenmoney_sync`
- opt-in disabled: write tool is not registered, so no runtime error should be needed
- API unauthorized: `ZenMoney API returned 401; check ZENMONEY_ACCESS_TOKEN`
- network failure: `ZenMoney API request failed`
- conflict: structured `status: "conflict"` result

The server must not include access tokens, full API request bodies, full API responses, or unrelated financial records in error text.

## Testing Strategy

Tests use mocked API responses and must not call the real ZenMoney API by default.

Coverage:

- config parses `ZENMONEY_ENABLE_WRITE_TOOLS` and `--enable-write-tools`.
- write tools are not registered by default.
- write tools are registered only with explicit opt-in.
- write tools require initialized snapshot.
- create tools build valid diff payloads with generated UUIDs and timestamps.
- update/delete tools require `expectedChanged`.
- pre-sync conflict aborts before write diff submission.
- deleted-remotely conflict aborts before write diff submission.
- concurrent write calls are serialized.
- manual sync and write calls are serialized.
- response merge is the only source of post-write snapshot state.
- HTTP success without verification returns `verification_failed`.
- remote-won response returns `remote_won`.
- transaction convenience tools validate cross-currency transfer amounts.
- account/tag/merchant delete guard checks prevent unsafe deletion.
- budget write tools are absent.
- errors are sanitized.

Manual smoke tests with a real token should be limited to a disposable transaction:

1. Enable write tools explicitly.
2. Full sync.
3. Create a small clearly marked test transaction.
4. Verify it appears through read tools.
5. Soft-delete it.
6. Verify it no longer appears in default transaction lists.

Real smoke tests should not create accounts, tags, merchants, reminders, or reminder markers without explicit user approval.

## Documentation Updates

README and `mcp-config.example.json` should keep read-only mode as the default.

Add a separate write-tools section:

- explain that write tools are disabled by default.
- show env opt-in.
- show launch arg opt-in.
- explain `expectedChanged` workflow.
- explain that budget writes are not supported.
- warn that enabled write tools can modify ZenMoney data.

Example MCP config:

```json
{
  "mcpServers": {
    "zenmoney": {
      "command": "npx",
      "args": ["-y", "@nonnname/zenmoney-mcp", "--enable-write-tools"],
      "env": {
        "ZENMONEY_ACCESS_TOKEN": "paste-token-here",
        "ZENMONEY_SYNC_ON_START": "true"
      }
    }
  }
}
```

Equivalent env opt-in:

```json
{
  "env": {
    "ZENMONEY_ACCESS_TOKEN": "paste-token-here",
    "ZENMONEY_ENABLE_WRITE_TOOLS": "true"
  }
}
```
