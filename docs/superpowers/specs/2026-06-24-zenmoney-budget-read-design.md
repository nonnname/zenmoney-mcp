# ZenMoney Budget Read Design

## Goal

Add first-class read-only budget support for common budget-control questions, such as:

- How much is left in the Food budget this month?
- How much has been spent against category X?
- Is category X over budget?

The user will continue to configure budgets in the ZenMoney application. This MCP server will only read synchronized budget data from memory and calculate budget status from the cached transactions, tags, and budgets.

## Scope

In scope:

- Correctly model ZenMoney budget fields returned by `/v8/diff/`.
- Keep budget data memory-only, consistent with the project privacy model.
- Preserve the existing `zenmoney_list_budgets` tool and `zenmoney://budgets` resource.
- Add a read-only category budget status tool.
- Include direct child categories in spending calculations by default.
- Return structured JSON that an MCP client can inspect.
- Keep budget writes explicitly unsupported.

Out of scope:

- Creating, updating, deleting, or clearing ZenMoney budgets.
- Adding budget write tools, even when write tools are enabled.
- Persisting budget snapshots or financial records to disk.
- Matching categories by title in the new status tool.
- Recreating ZenMoney app forecast behavior for unlocked budgets.
- Multi-level category trees beyond the one parent-child level exposed by ZenMoney tags.

## API Basis

ZenMoney budgets are synchronized through `/v8/diff/` under the `budget` array.

The budget fields used by this design are:

- `changed`: Unix timestamp of the budget record version.
- `user`: owning ZenMoney user id.
- `tag`: category id, `null` for uncategorized operations, or `00000000-0000-0000-0000-000000000000` for the total month budget.
- `date`: budget month date in `yyyy-MM-dd`, normally the first day of the month.
- `income`: income budget amount.
- `incomeLock`: whether income budget value is locked.
- `outcome`: outcome budget amount.
- `outcomeLock`: whether outcome budget value is locked.

For this first iteration, only outcome budgets are analyzed. Income budget fields remain modeled and exposed, but no income budget status tool is added.

If `outcomeLock` is `true`, `outcome` is treated as the configured expense budget amount.

If `outcomeLock` is `false`, `outcome` is still returned and used for the factual spent-vs-outcome calculation, but the result is marked as `budgetMode: "unlocked"`. The server will not try to add planned operations to mimic ZenMoney app forecasts in this iteration.

Relevant references:

- Official ZenMoney API wiki: `https://github.com/zenmoney/ZenPlugins/wiki/ZenMoney-API`
- SleepWalker TypeScript API types: `https://github.com/SleepWalker/zenmoney-api/blob/master/src/types.ts`
- Felixoid Python budget model: `https://github.com/Felixoid/python-zenmoney/blob/master/zenmoney/budget.py`
- sakost Rust budget model: `https://github.com/sakost/zenmoney-rs/blob/master/src/models/budget.rs`

## Budget Identity

Budget records do not have an `id`. The snapshot must key budgets by the stable tuple:

```text
user:date:tag
```

Where:

- `user` is converted to string.
- `date` is the raw budget `date`.
- `tag` is converted to string, with `null` represented explicitly.

This replaces any id-based assumptions for budget lookup and deletion handling.

Deletion records for budgets remain a secondary concern. Since the public API documentation describes clearing a budget by setting the relevant lock to `false` and the amount to `0`, the first implementation should not add budget delete tools or rely on `deletion` for budget changes.

## Snapshot Changes

`ZenMoneyBudget` should become a typed entity with these optional fields matching API data:

```ts
export type ZenMoneyBudget = ZenMoneyEntity & {
  changed?: number;
  user?: number;
  tag?: string | null;
  date?: string;
  income?: number;
  incomeLock?: boolean;
  outcome?: number;
  outcomeLock?: boolean;
};
```

The snapshot should expose:

- `listBudgets(options)`: existing method, extended with optional filters.
- `getBudget(options)`: returns one budget by `month`, `tagId`, and optionally `userId`.
- `listChildTags(parentId)`: returns direct child tags for a parent category.

`listBudgets` filters:

- `month?: string`, in `YYYY-MM`.
- `tagId?: string | null`.
- `userId?: number`.

The existing `month` behavior should keep matching budget records whose `date` starts with the month string. Input validation for the MCP tool should require `YYYY-MM` for new status calculations.

## New Tool

Add read-only tool:

```text
zenmoney_get_budget_status
```

Input schema:

```json
{
  "month": "2026-06",
  "tagId": "tag-food",
  "includeChildren": true,
  "userId": 1
}
```

Fields:

- `month`: required `YYYY-MM`.
- `tagId`: required category id for category budget status.
- `includeChildren`: optional boolean, defaults to `true`.
- `userId`: optional user id. If omitted, use `snapshot.getPrimaryUser()?.id` when available.

The first iteration does not support total budget status or uncategorized budget status through this tool. Those can be added later with explicit input modes, because `null` and the special all-zero UUID need careful API semantics in the public MCP contract.

## Tool Result

Applied category budget status:

```json
{
  "status": "found",
  "month": "2026-06",
  "userId": 1,
  "tagId": "tag-food",
  "tagTitle": "Food",
  "includeChildren": true,
  "matchedTagIds": ["tag-food", "tag-cafe", "tag-groceries"],
  "budget": 50000,
  "spent": 32100,
  "remaining": 17900,
  "overspent": false,
  "outcomeLock": true,
  "budgetMode": "locked",
  "transactionCount": 18
}
```

Unlocked budget status:

```json
{
  "status": "found",
  "month": "2026-06",
  "userId": 1,
  "tagId": "tag-food",
  "tagTitle": "Food",
  "includeChildren": true,
  "matchedTagIds": ["tag-food", "tag-cafe"],
  "budget": 50000,
  "spent": 32100,
  "remaining": 17900,
  "overspent": false,
  "outcomeLock": false,
  "budgetMode": "unlocked",
  "transactionCount": 18,
  "note": "Budget outcome is unlocked; ZenMoney may include planned operations in the app forecast."
}
```

Budget not configured:

```json
{
  "status": "not_found",
  "month": "2026-06",
  "userId": 1,
  "tagId": "tag-food",
  "tagTitle": "Food",
  "includeChildren": true,
  "matchedTagIds": ["tag-food", "tag-cafe"],
  "spent": 32100,
  "transactionCount": 18,
  "message": "Budget is not configured for this category and month."
}
```

The not-found result is not an MCP error. It is valid business state.

Validation and cache errors remain MCP errors:

- cache not initialized: existing `ZenMoney cache is not initialized; run zenmoney_sync`.
- invalid month format.
- unknown `tagId`.
- user cannot be resolved when `userId` is omitted and no primary user exists.

## Spending Calculation

For `month = YYYY-MM`, the date range is:

- `dateFrom = YYYY-MM-01`
- `dateTo = last day of the same month`

The calculation includes a transaction when all of these are true:

- `transaction.deleted !== true`
- `transaction.date` is within the month
- `transaction.tag` contains at least one `matchedTagId`

`matchedTagIds` is:

- `[tagId]` when `includeChildren` is `false`.
- `[tagId, ...directChildren]` when `includeChildren` is `true`.

Only direct child categories are included. ZenMoney category nesting is documented as one level, and the current project has only `parent` on tags.

Spent amount is:

```text
sum(transaction.outcome || 0)
```

Remaining amount is:

```text
budget.outcome - spent
```

Overspent is:

```text
remaining < 0
```

Transactions with multiple tags are counted once if any tag matches. This prevents double-counting when a transaction has both a parent and child tag.

The calculation does not filter by account in the first iteration.

## Existing Tool And Resource Behavior

`zenmoney_list_budgets` remains available. Its output should continue to expose raw synced budget records, now with the typed fields documented in the schema.

The input schema can be extended conservatively:

```json
{
  "month": "2026-06",
  "tagId": "tag-food",
  "userId": 1
}
```

Existing clients using only `month` continue to work.

`zenmoney://budgets` remains a raw data resource over the memory snapshot.

`zenmoney://schema/budget` should document:

- no `id`
- composite identity by `user`, `date`, and `tag`
- `tag` special values
- `outcomeLock` caveat
- clearing/removing budgets is not supported by MCP write tools

## Privacy And Safety

This feature is read-only:

- no outgoing mutating `/diff/` payloads are added.
- no budget write tool is registered.
- no disk persistence is added.
- no financial records are logged.

The default readonly client guard remains unchanged.

## Testing

Add focused tests for:

- budget fields are preserved in `ZenMoneySnapshot`.
- budget records are keyed by `user:date:tag`, including `tag: null`.
- `listBudgets` filters by month, tag, and user.
- `getBudget` returns the requested category budget.
- child tag lookup returns direct children.
- `zenmoney_get_budget_status` computes locked budget status.
- `includeChildren: true` includes direct child category transactions by default.
- `includeChildren: false` excludes child category transactions.
- deleted transactions are excluded.
- transactions with multiple matching tags are counted once.
- missing budget returns `status: "not_found"` with spent amount.
- `outcomeLock: false` returns `budgetMode: "unlocked"` and the note.
- unknown tag id returns an MCP error.
- uninitialized snapshot returns the existing cache error.
- resources and schemas still register as before.

## Future Work

Potential follow-up designs:

- total month budget status for the all-zero UUID budget.
- uncategorized budget status for `tag: null`.
- income budget status.
- forecast/effective budget calculation using planned operations.
- gated budget write support after a separate design review.
