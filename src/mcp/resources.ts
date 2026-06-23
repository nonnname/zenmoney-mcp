import { ResourceTemplate } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { ZenMoneySnapshot } from "../zenmoney/snapshot.js";
import { assertInitialized } from "./format.js";

export type JsonResourceResult = {
  contents: Array<{
    uri: string;
    mimeType: string;
    text: string;
  }>;
};

type ResourceRegistrar = {
  registerResource(
    name: string,
    uriOrTemplate: string | ResourceTemplate,
    config: { title?: string; description?: string; mimeType?: string },
    callback: (...args: any[]) => JsonResourceResult | Promise<JsonResourceResult>
  ): unknown;
};

export type ZenMoneyResourceDependencies = {
  snapshot: ZenMoneySnapshot;
};

export type ZenMoneyResourceHandlers = ReturnType<typeof createZenMoneyResourceHandlers>;

export function createZenMoneyResourceHandlers(dependencies: ZenMoneyResourceDependencies) {
  const { snapshot } = dependencies;

  return {
    status: (uri: string): Promise<JsonResourceResult> =>
      asResourceResult(uri, () => snapshot.getStatus()),

    schema: (uri: string, schemaName: SchemaName): Promise<JsonResourceResult> =>
      asResourceResult(uri, () => schemas[schemaName]),

    accounts: (uri: string): Promise<JsonResourceResult> =>
      asDataResourceResult(uri, snapshot, () => snapshot.listAccounts()),

    transactions: (uri: string): Promise<JsonResourceResult> =>
      asDataResourceResult(uri, snapshot, () => snapshot.listTransactions()),

    transactionById: (uri: string, id: string): Promise<JsonResourceResult> =>
      asDataResourceResult(uri, snapshot, () => snapshot.getTransaction(id) ?? null),

    tags: (uri: string): Promise<JsonResourceResult> =>
      asDataResourceResult(uri, snapshot, () => snapshot.listTags()),

    merchants: (uri: string): Promise<JsonResourceResult> =>
      asDataResourceResult(uri, snapshot, () => snapshot.listMerchants()),

    budgets: (uri: string): Promise<JsonResourceResult> =>
      asDataResourceResult(uri, snapshot, () => snapshot.listBudgets())
  };
}

export function registerZenMoneyResources(
  server: ResourceRegistrar,
  handlers: ZenMoneyResourceHandlers
): void {
  server.registerResource(
    "zenmoney_status",
    "zenmoney://status",
    {
      title: "ZenMoney Status",
      description: "ZenMoney memory cache status.",
      mimeType: "application/json"
    },
    (uri: URL) => handlers.status(uri.href)
  );

  registerSchema(server, handlers, "account");
  registerSchema(server, handlers, "transaction");
  registerSchema(server, handlers, "tag");
  registerSchema(server, handlers, "merchant");
  registerSchema(server, handlers, "budget");

  server.registerResource(
    "zenmoney_accounts",
    "zenmoney://accounts",
    { title: "ZenMoney Accounts", mimeType: "application/json" },
    (uri: URL) => handlers.accounts(uri.href)
  );
  server.registerResource(
    "zenmoney_transactions",
    "zenmoney://transactions",
    { title: "ZenMoney Transactions", mimeType: "application/json" },
    (uri: URL) => handlers.transactions(uri.href)
  );
  server.registerResource(
    "zenmoney_transaction_by_id",
    new ResourceTemplate("zenmoney://transactions/{id}", { list: undefined }),
    { title: "ZenMoney Transaction", mimeType: "application/json" },
    (uri: URL, variables: { id: string | string[] }) =>
      handlers.transactionById(uri.href, Array.isArray(variables.id) ? variables.id[0] : variables.id)
  );
  server.registerResource(
    "zenmoney_tags",
    "zenmoney://tags",
    { title: "ZenMoney Tags", mimeType: "application/json" },
    (uri: URL) => handlers.tags(uri.href)
  );
  server.registerResource(
    "zenmoney_merchants",
    "zenmoney://merchants",
    { title: "ZenMoney Merchants", mimeType: "application/json" },
    (uri: URL) => handlers.merchants(uri.href)
  );
  server.registerResource(
    "zenmoney_budgets",
    "zenmoney://budgets",
    { title: "ZenMoney Budgets", mimeType: "application/json" },
    (uri: URL) => handlers.budgets(uri.href)
  );
}

function registerSchema(
  server: ResourceRegistrar,
  handlers: ZenMoneyResourceHandlers,
  schemaName: SchemaName
): void {
  server.registerResource(
    `zenmoney_schema_${schemaName}`,
    `zenmoney://schema/${schemaName}`,
    {
      title: `ZenMoney ${schemaName} schema`,
      mimeType: "application/json"
    },
    (uri: URL) => handlers.schema(uri.href, schemaName)
  );
}

async function asResourceResult(
  uri: string,
  read: () => unknown | Promise<unknown>
): Promise<JsonResourceResult> {
  return jsonResource(uri, await read());
}

async function asDataResourceResult(
  uri: string,
  snapshot: ZenMoneySnapshot,
  read: () => unknown | Promise<unknown>
): Promise<JsonResourceResult> {
  try {
    assertInitialized(snapshot.getStatus().initialized);
    return jsonResource(uri, await read());
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "ZenMoney cache is not initialized; run zenmoney_sync";
    return textResource(uri, message);
  }
}

function jsonResource(uri: string, data: unknown): JsonResourceResult {
  return {
    contents: [
      {
        uri,
        mimeType: "application/json",
        text: JSON.stringify(data, null, 2)
      }
    ]
  };
}

function textResource(uri: string, text: string): JsonResourceResult {
  return {
    contents: [
      {
        uri,
        mimeType: "text/plain",
        text
      }
    ]
  };
}

type SchemaName = "account" | "transaction" | "tag" | "merchant" | "budget";

const schemas: Record<SchemaName, Record<string, unknown>> = {
  account: {
    name: "account",
    id: "string UUID",
    fields: [
      "title",
      "type",
      "instrument",
      "balance",
      "archive",
      "inBalance",
      "savings"
    ]
  },
  transaction: {
    name: "transaction",
    id: "string UUID",
    fields: [
      "date",
      "incomeAccount",
      "income",
      "outcomeAccount",
      "outcome",
      "tag",
      "merchant",
      "payee",
      "comment",
      "deleted"
    ],
    note: "Amounts are stored in ZenMoney income/outcome fields; deleted transactions are hidden by default."
  },
  tag: {
    name: "tag",
    id: "string UUID",
    fields: ["title", "parent", "showIncome", "showOutcome", "budgetIncome", "budgetOutcome"]
  },
  merchant: {
    name: "merchant",
    id: "string UUID",
    fields: ["title"]
  },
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
};
