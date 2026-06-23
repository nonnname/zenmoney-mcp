# ZenMoney Budget Read Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add read-only category budget status support so MCP clients can ask how much remains in a ZenMoney category budget.

**Architecture:** Extend the existing in-memory snapshot with typed budget lookup, child-tag lookup, and uncapped outcome-spending aggregation. Add a focused budget-status helper used by `src/mcp/tools.ts`, keeping the MCP handler thin and preserving the existing read-only safety model.

**Tech Stack:** TypeScript, Node.js, MCP SDK, Zod input schemas, Vitest.

---

## File Structure

- Modify `src/zenmoney/types.ts`: make `ZenMoneyBudget` reflect the ZenMoney API budget fields.
- Modify `src/zenmoney/snapshot.ts`: add budget filters, `getBudget`, `listChildTags`, and uncapped outcome spending aggregation.
- Create `src/mcp/budget-status.ts`: compute structured budget status from a `ZenMoneySnapshot`.
- Modify `src/mcp/tools.ts`: register `zenmoney_get_budget_status`, extend `zenmoney_list_budgets` filters, and delegate status calculation.
- Modify `src/mcp/resources.ts`: document budget schema identity and caveats.
- Modify `tests/snapshot.test.ts`: cover budget identity, budget filters, child tags, and spending aggregation.
- Modify `tests/tools.test.ts`: cover MCP budget status behavior and tool registration.
- Modify `tests/resources.test.ts`: cover updated budget schema.
- Modify `README.md`: document the new read-only tool and budget-write limitation.
- Modify `docs/mcp-test-requests.md`: add manual budget-status test prompts.

## Task 1: Snapshot Budget Model And Queries

**Files:**
- Modify: `src/zenmoney/types.ts`
- Modify: `src/zenmoney/snapshot.ts`
- Test: `tests/snapshot.test.ts`

- [ ] **Step 1: Write failing snapshot tests**

Add these tests inside `describe("ZenMoneySnapshot", () => { ... })` in `tests/snapshot.test.ts`:

```ts
  it("preserves budget fields and filters budgets by month, tag, and user", () => {
    const snapshot = createSnapshot();
    snapshot.mergeDiff({
      serverTimestamp: 10,
      budget: [
        {
          changed: 100,
          user: 1,
          tag: "tag-food",
          date: "2026-06-01",
          income: 0,
          incomeLock: false,
          outcome: 500,
          outcomeLock: true
        },
        {
          changed: 101,
          user: 1,
          tag: null,
          date: "2026-06-01",
          income: 0,
          incomeLock: false,
          outcome: 100,
          outcomeLock: false
        },
        {
          changed: 102,
          user: 2,
          tag: "tag-food",
          date: "2026-06-01",
          income: 0,
          incomeLock: false,
          outcome: 700,
          outcomeLock: true
        }
      ]
    });

    expect(snapshot.listBudgets({ month: "2026-06", tagId: "tag-food", userId: 1 })).toEqual([
      {
        changed: 100,
        user: 1,
        tag: "tag-food",
        date: "2026-06-01",
        income: 0,
        incomeLock: false,
        outcome: 500,
        outcomeLock: true
      }
    ]);
    expect(snapshot.getBudget({ month: "2026-06", tagId: "tag-food", userId: 1 })).toMatchObject({
      outcome: 500,
      outcomeLock: true
    });
    expect(snapshot.getBudget({ month: "2026-06", tagId: null, userId: 1 })).toMatchObject({
      tag: null,
      outcome: 100
    });
  });

  it("replaces budgets by user, date, and tag composite key", () => {
    const snapshot = createSnapshot();

    snapshot.mergeDiff({
      serverTimestamp: 10,
      budget: [
        {
          changed: 100,
          user: 1,
          tag: "tag-food",
          date: "2026-06-01",
          income: 0,
          incomeLock: false,
          outcome: 500,
          outcomeLock: true
        }
      ]
    });
    snapshot.mergeDiff({
      serverTimestamp: 11,
      budget: [
        {
          changed: 101,
          user: 1,
          tag: "tag-food",
          date: "2026-06-01",
          income: 0,
          incomeLock: false,
          outcome: 650,
          outcomeLock: true
        }
      ]
    });

    expect(snapshot.listBudgets({ month: "2026-06", tagId: "tag-food", userId: 1 })).toEqual([
      expect.objectContaining({ changed: 101, outcome: 650 })
    ]);
  });

  it("lists direct child tags for a category", () => {
    const snapshot = createSnapshot();
    snapshot.mergeDiff({
      serverTimestamp: 10,
      tag: [
        { id: "tag-food", title: "Food", parent: null },
        { id: "tag-cafe", title: "Cafe", parent: "tag-food" },
        { id: "tag-grocery", title: "Grocery", parent: "tag-food" },
        { id: "tag-other", title: "Other", parent: null }
      ]
    });

    expect(snapshot.listChildTags("tag-food").map((tag) => tag.id)).toEqual([
      "tag-cafe",
      "tag-grocery"
    ]);
  });

  it("sums uncapped outcome spending for matching tags without double-counting transactions", () => {
    const snapshot = createSnapshot();
    snapshot.mergeDiff({
      serverTimestamp: 10,
      transaction: [
        { id: "parent", date: "2026-06-01", tag: ["tag-food"], outcome: 100, deleted: false },
        { id: "child", date: "2026-06-02", tag: ["tag-cafe"], outcome: 25, deleted: false },
        {
          id: "both",
          date: "2026-06-03",
          tag: ["tag-food", "tag-cafe"],
          outcome: 10,
          deleted: false
        },
        { id: "deleted", date: "2026-06-04", tag: ["tag-food"], outcome: 999, deleted: true },
        { id: "wrong-month", date: "2026-07-01", tag: ["tag-food"], outcome: 999, deleted: false },
        { id: "income-only", date: "2026-06-05", tag: ["tag-food"], income: 1000, deleted: false }
      ]
    });

    expect(
      snapshot.sumOutcomeSpending({
        dateFrom: "2026-06-01",
        dateTo: "2026-06-30",
        tagIds: ["tag-food", "tag-cafe"]
      })
    ).toEqual({ spent: 135, transactionCount: 4 });
  });
```

- [ ] **Step 2: Run snapshot tests to verify failure**

Run:

```bash
npm test -- tests/snapshot.test.ts
```

Expected: FAIL because `listBudgets` does not accept `tagId`/`userId`, and `getBudget`, `listChildTags`, and `sumOutcomeSpending` do not exist.

- [ ] **Step 3: Update `ZenMoneyBudget` type**

Replace the current `ZenMoneyBudget` in `src/zenmoney/types.ts` with:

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

- [ ] **Step 4: Add snapshot query types**

In `src/zenmoney/snapshot.ts`, after `TransactionFilters`, add:

```ts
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
```

- [ ] **Step 5: Extend snapshot budget/tag/spending methods**

In `src/zenmoney/snapshot.ts`, replace the existing `listBudgets` method with:

```ts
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
```

Add this helper near `matchesTransaction`:

```ts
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
```

Replace `budgetKey` with:

```ts
function budgetKey(budget: ZenMoneyBudget): string {
  const tag = budget.tag === null ? "<null>" : String(budget.tag ?? "");
  return `${budget.user ?? ""}:${budget.date ?? ""}:${tag}`;
}
```

- [ ] **Step 6: Run snapshot tests to verify pass**

Run:

```bash
npm test -- tests/snapshot.test.ts
```

Expected: PASS.

- [ ] **Step 7: Commit snapshot changes**

Run:

```bash
git add src/zenmoney/types.ts src/zenmoney/snapshot.ts tests/snapshot.test.ts
git commit -m "feat: add budget snapshot queries"
```

## Task 2: Budget Status Tool Calculation

**Files:**
- Create: `src/mcp/budget-status.ts`
- Modify: `src/mcp/tools.ts`
- Test: `tests/tools.test.ts`

- [ ] **Step 1: Write failing tool tests**

In `tests/tools.test.ts`, add these tests before `it("sanitizes API failures", ...)`:

```ts
  it("calculates category budget status with child categories by default", async () => {
    const snapshot = createBudgetStatusSnapshot();
    const handlers = createZenMoneyToolHandlers({
      syncService: { sync: vi.fn(), getStatus: () => snapshot.getStatus() },
      snapshot,
      suggest: vi.fn()
    });

    const result = await handlers.zenmoney_get_budget_status({
      month: "2026-06",
      tagId: "tag-food"
    });

    expect(result.isError).toBeUndefined();
    expect(readJson(result)).toEqual({
      status: "found",
      month: "2026-06",
      userId: 1,
      tagId: "tag-food",
      tagTitle: "Food",
      includeChildren: true,
      matchedTagIds: ["tag-food", "tag-cafe", "tag-grocery"],
      budget: 500,
      spent: 175,
      remaining: 325,
      overspent: false,
      outcomeLock: true,
      budgetMode: "locked",
      transactionCount: 3
    });
  });

  it("can calculate category budget status without child categories", async () => {
    const snapshot = createBudgetStatusSnapshot();
    const handlers = createZenMoneyToolHandlers({
      syncService: { sync: vi.fn(), getStatus: () => snapshot.getStatus() },
      snapshot,
      suggest: vi.fn()
    });

    const result = await handlers.zenmoney_get_budget_status({
      month: "2026-06",
      tagId: "tag-food",
      includeChildren: false
    });

    expect(readJson(result)).toMatchObject({
      status: "found",
      includeChildren: false,
      matchedTagIds: ["tag-food"],
      budget: 500,
      spent: 100,
      remaining: 400,
      transactionCount: 1
    });
  });

  it("marks unlocked budgets while still returning factual spending", async () => {
    const snapshot = createBudgetStatusSnapshot();
    const handlers = createZenMoneyToolHandlers({
      syncService: { sync: vi.fn(), getStatus: () => snapshot.getStatus() },
      snapshot,
      suggest: vi.fn()
    });

    const result = await handlers.zenmoney_get_budget_status({
      month: "2026-06",
      tagId: "tag-fun"
    });

    expect(readJson(result)).toMatchObject({
      status: "found",
      tagId: "tag-fun",
      budget: 80,
      spent: 120,
      remaining: -40,
      overspent: true,
      outcomeLock: false,
      budgetMode: "unlocked",
      note: "Budget outcome is unlocked; ZenMoney may include planned operations in the app forecast."
    });
  });

  it("returns not_found when a category budget is not configured", async () => {
    const snapshot = createBudgetStatusSnapshot();
    const handlers = createZenMoneyToolHandlers({
      syncService: { sync: vi.fn(), getStatus: () => snapshot.getStatus() },
      snapshot,
      suggest: vi.fn()
    });

    const result = await handlers.zenmoney_get_budget_status({
      month: "2026-06",
      tagId: "tag-missing-budget"
    });

    expect(result.isError).toBeUndefined();
    expect(readJson(result)).toMatchObject({
      status: "not_found",
      month: "2026-06",
      tagId: "tag-missing-budget",
      tagTitle: "Missing Budget",
      spent: 30,
      transactionCount: 1,
      message: "Budget is not configured for this category and month."
    });
  });

  it("returns MCP errors for invalid budget status input", async () => {
    const snapshot = createBudgetStatusSnapshot();
    const handlers = createZenMoneyToolHandlers({
      syncService: { sync: vi.fn(), getStatus: () => snapshot.getStatus() },
      snapshot,
      suggest: vi.fn()
    });

    const invalidMonth = await handlers.zenmoney_get_budget_status({
      month: "2026-6",
      tagId: "tag-food"
    });
    const missingTag = await handlers.zenmoney_get_budget_status({
      month: "2026-06",
      tagId: "unknown"
    });

    expect(invalidMonth.isError).toBe(true);
    expect(invalidMonth.content[0]?.text).toBe("month must be in YYYY-MM format");
    expect(missingTag.isError).toBe(true);
    expect(missingTag.content[0]?.text).toBe("Tag not found: unknown");
  });
```

Add this helper near `createInitializedSnapshot()`:

```ts
function createBudgetStatusSnapshot() {
  const snapshot = createSnapshot();
  snapshot.mergeDiff({
    serverTimestamp: 10,
    user: [{ id: 1, login: "owner", currency: 840, parent: null }],
    tag: [
      { id: "tag-food", user: 1, title: "Food", parent: null },
      { id: "tag-cafe", user: 1, title: "Cafe", parent: "tag-food" },
      { id: "tag-grocery", user: 1, title: "Grocery", parent: "tag-food" },
      { id: "tag-fun", user: 1, title: "Fun", parent: null },
      { id: "tag-missing-budget", user: 1, title: "Missing Budget", parent: null }
    ],
    budget: [
      {
        changed: 100,
        user: 1,
        tag: "tag-food",
        date: "2026-06-01",
        income: 0,
        incomeLock: false,
        outcome: 500,
        outcomeLock: true
      },
      {
        changed: 101,
        user: 1,
        tag: "tag-fun",
        date: "2026-06-01",
        income: 0,
        incomeLock: false,
        outcome: 80,
        outcomeLock: false
      }
    ],
    transaction: [
      { id: "food", date: "2026-06-01", tag: ["tag-food"], outcome: 100, deleted: false },
      { id: "cafe", date: "2026-06-02", tag: ["tag-cafe"], outcome: 50, deleted: false },
      { id: "grocery", date: "2026-06-03", tag: ["tag-grocery"], outcome: 25, deleted: false },
      { id: "fun", date: "2026-06-04", tag: ["tag-fun"], outcome: 120, deleted: false },
      {
        id: "missing-budget-spend",
        date: "2026-06-05",
        tag: ["tag-missing-budget"],
        outcome: 30,
        deleted: false
      },
      { id: "deleted", date: "2026-06-06", tag: ["tag-food"], outcome: 999, deleted: true },
      { id: "wrong-month", date: "2026-07-01", tag: ["tag-food"], outcome: 999, deleted: false }
    ]
  });
  return snapshot;
}
```

Update the registration expectation in `it("registers all tools", ...)` to include `"zenmoney_get_budget_status"` immediately after `"zenmoney_list_budgets"`.

- [ ] **Step 2: Run tool tests to verify failure**

Run:

```bash
npm test -- tests/tools.test.ts
```

Expected: FAIL because `zenmoney_get_budget_status` does not exist.

- [ ] **Step 3: Create budget status helper**

Create `src/mcp/budget-status.ts`:

```ts
import type { ZenMoneySnapshot } from "../zenmoney/snapshot.js";

export type BudgetStatusArgs = {
  month: string;
  tagId: string;
  includeChildren?: boolean;
  userId?: number;
};

const MONTH_PATTERN = /^\d{4}-\d{2}$/;
const UNLOCKED_BUDGET_NOTE =
  "Budget outcome is unlocked; ZenMoney may include planned operations in the app forecast.";

export function getBudgetStatus(snapshot: ZenMoneySnapshot, args: BudgetStatusArgs) {
  const { dateFrom, dateTo } = monthDateRange(args.month);
  const tag = snapshot.getTag(args.tagId);
  if (!tag) {
    throw new Error(`Tag not found: ${args.tagId}`);
  }

  const userId = args.userId ?? snapshot.getPrimaryUser()?.id;
  if (userId === undefined) {
    throw new Error("ZenMoney user cannot be resolved for budget status.");
  }

  const includeChildren = args.includeChildren ?? true;
  const childTagIds = includeChildren
    ? snapshot.listChildTags(args.tagId).map((child) => child.id)
    : [];
  const matchedTagIds = [args.tagId, ...childTagIds];
  const spending = snapshot.sumOutcomeSpending({
    dateFrom,
    dateTo,
    tagIds: matchedTagIds
  });

  const base = {
    month: args.month,
    userId,
    tagId: args.tagId,
    tagTitle: tag.title ?? null,
    includeChildren,
    matchedTagIds,
    spent: spending.spent,
    transactionCount: spending.transactionCount
  };
  const budget = snapshot.getBudget({ month: args.month, tagId: args.tagId, userId });

  if (!budget) {
    return {
      status: "not_found",
      ...base,
      message: "Budget is not configured for this category and month."
    };
  }

  const budgetAmount = Number(budget.outcome ?? 0);
  const remaining = budgetAmount - spending.spent;
  const outcomeLock = budget.outcomeLock === true;

  return {
    status: "found",
    ...base,
    budget: budgetAmount,
    remaining,
    overspent: remaining < 0,
    outcomeLock,
    budgetMode: outcomeLock ? "locked" : "unlocked",
    ...(outcomeLock ? {} : { note: UNLOCKED_BUDGET_NOTE })
  };
}

function monthDateRange(month: string): { dateFrom: string; dateTo: string } {
  if (!MONTH_PATTERN.test(month)) {
    throw new Error("month must be in YYYY-MM format");
  }

  const year = Number(month.slice(0, 4));
  const monthNumber = Number(month.slice(5, 7));
  if (monthNumber < 1 || monthNumber > 12) {
    throw new Error("month must be in YYYY-MM format");
  }

  const lastDay = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  return {
    dateFrom: `${month}-01`,
    dateTo: `${month}-${String(lastDay).padStart(2, "0")}`
  };
}
```

- [ ] **Step 4: Wire tool handler and registration**

In `src/mcp/tools.ts`, add the import:

```ts
import { getBudgetStatus, type BudgetStatusArgs } from "./budget-status.js";
```

Change `zenmoney_list_budgets` args type to:

```ts
    zenmoney_list_budgets: (args: {
      month?: string;
      tagId?: string | null;
      userId?: number;
    }): Promise<JsonToolResult> =>
```

Add this handler after `zenmoney_list_budgets`:

```ts
    zenmoney_get_budget_status: (args: BudgetStatusArgs): Promise<JsonToolResult> =>
      asToolResult(() => {
        assertInitialized(snapshot.getStatus().initialized);
        return getBudgetStatus(snapshot, args);
      }),
```

Extend the `zenmoney_list_budgets` input schema:

```ts
      inputSchema: {
        month: z.string().optional(),
        tagId: z.string().nullable().optional(),
        userId: z.number().int().optional()
      }
```

Register the new tool after `zenmoney_list_budgets`:

```ts
  server.registerTool(
    "zenmoney_get_budget_status",
    {
      title: "ZenMoney Budget Status",
      description: "Calculate read-only spending and remaining amount for a category budget.",
      inputSchema: {
        month: z.string(),
        tagId: z.string(),
        includeChildren: z.boolean().optional(),
        userId: z.number().int().optional()
      }
    },
    handlers.zenmoney_get_budget_status
  );
```

- [ ] **Step 5: Run tool tests to verify pass**

Run:

```bash
npm test -- tests/tools.test.ts
```

Expected: PASS.

- [ ] **Step 6: Commit budget status tool**

Run:

```bash
git add src/mcp/budget-status.ts src/mcp/tools.ts tests/tools.test.ts
git commit -m "feat: add zenmoney budget status tool"
```

## Task 3: Resources And Documentation

**Files:**
- Modify: `src/mcp/resources.ts`
- Modify: `tests/resources.test.ts`
- Modify: `README.md`
- Modify: `docs/mcp-test-requests.md`

- [ ] **Step 1: Write failing resource schema test**

In `tests/resources.test.ts`, add this assertion to `it("returns status and schema resources as JSON", ...)` after the transaction schema assertion:

```ts
    expect(readJson(await handlers.schema("zenmoney://schema/budget", "budget"))).toMatchObject({
      name: "budget",
      identity: ["user", "date", "tag"],
      note: expect.stringContaining("Budget records do not have an id")
    });
```

Run:

```bash
npm test -- tests/resources.test.ts
```

Expected: FAIL because the budget schema does not expose `identity` or the expanded note.

- [ ] **Step 2: Update budget schema**

In `src/mcp/resources.ts`, replace the `budget` schema object with:

```ts
  budget: {
    name: "budget",
    identity: ["user", "date", "tag"],
    fields: [
      "changed",
      "user",
      "date",
      "tag",
      "income",
      "incomeLock",
      "outcome",
      "outcomeLock"
    ],
    tagValues: {
      category: "Tag id for category budgets",
      uncategorized: null,
      total: "00000000-0000-0000-0000-000000000000"
    },
    note:
      "Budget records do not have an id. This MCP server reads budgets only; configure or clear budgets in the ZenMoney application."
  }
```

- [ ] **Step 3: Run resource tests to verify pass**

Run:

```bash
npm test -- tests/resources.test.ts
```

Expected: PASS.

- [ ] **Step 4: Update README tools and budget notes**

In `README.md`, add `zenmoney_get_budget_status` after `zenmoney_list_budgets` in the Tools list.

Add this paragraph after the Tools list:

```md
`zenmoney_get_budget_status` calculates read-only category budget status for a month. It reports the configured outcome budget, actual spending, remaining amount, overspend state, and matched category ids. Child categories are included by default with `includeChildren: true`.
```

Keep this existing sentence in Optional Write Tools:

```md
Budget writes are not supported.
```

- [ ] **Step 5: Update manual MCP test prompts**

In `docs/mcp-test-requests.md`, add:

```md
Call zenmoney_get_budget_status with {"month":"2026-06","tagId":"tag-food"} and explain how much is left.

Call zenmoney_get_budget_status with {"month":"2026-06","tagId":"tag-food","includeChildren":false} and compare it with the default child-category behavior.
```

- [ ] **Step 6: Run docs-adjacent tests**

Run:

```bash
npm test -- tests/resources.test.ts tests/publication.test.ts
```

Expected: PASS.

- [ ] **Step 7: Commit resources and docs**

Run:

```bash
git add src/mcp/resources.ts tests/resources.test.ts README.md docs/mcp-test-requests.md
git commit -m "docs: document zenmoney budget status"
```

## Task 4: Full Verification

**Files:**
- No source files should be modified in this task.

- [ ] **Step 1: Run full test suite**

Run:

```bash
npm test
```

Expected: PASS.

- [ ] **Step 2: Run build**

Run:

```bash
npm run build
```

Expected: PASS.

- [ ] **Step 3: Inspect final diff and status**

Run:

```bash
git status --short
git log --oneline -5
```

Expected: clean working tree after the task commits, and recent commits include the budget snapshot, budget status tool, and documentation commits.
