import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import type { Transport } from "@modelcontextprotocol/sdk/shared/transport.js";
import type { ZenMoneyConfig } from "./config.js";
import { loadConfigFromEnvironment } from "./config.js";
import {
  createZenMoneyResourceHandlers,
  registerZenMoneyResources
} from "./mcp/resources.js";
import { createZenMoneyToolHandlers, registerZenMoneyTools } from "./mcp/tools.js";
import {
  createZenMoneyWriteToolHandlers,
  registerZenMoneyWriteTools
} from "./mcp/write-tools.js";
import { ZenMoneyClient, type FetchLike } from "./zenmoney/client.js";
import { ZenMoneyOperationQueue } from "./zenmoney/operation-queue.js";
import { ZenMoneySnapshot } from "./zenmoney/snapshot.js";
import { ZenMoneySyncService } from "./zenmoney/sync.js";
import { ZenMoneyWriteService } from "./zenmoney/write-service.js";

type ServerLike = {
  registerTool: (...args: any[]) => unknown;
  registerResource: (...args: any[]) => unknown;
  connect: (transport: any) => Promise<void> | void;
};

export type ZenMoneyRuntime = {
  server: ServerLike;
  snapshot: ZenMoneySnapshot;
  client: ZenMoneyClient;
  syncService: ZenMoneySyncService;
};

export type CreateServerOptions = {
  config: ZenMoneyConfig;
  fetch?: FetchLike;
  server?: ServerLike;
};

export function createZenMoneyMcpServer(options: CreateServerOptions): ZenMoneyRuntime {
  const server =
    options.server ??
    new McpServer({
      name: "zenmoney-mcp",
      version: "0.1.0"
    });

  const client = new ZenMoneyClient({
    accessToken: options.config.accessToken,
    allowMutatingDiff: options.config.writeToolsEnabled,
    baseUrl: options.config.apiBaseUrl,
    requestTimeoutMs: options.config.requestTimeoutMs,
    fetch: options.fetch
  });
  const snapshot = new ZenMoneySnapshot({
    defaultResultLimit: options.config.defaultResultLimit,
    maxResultLimit: options.config.maxResultLimit
  });
  const operationQueue = new ZenMoneyOperationQueue();
  const syncService = new ZenMoneySyncService({
    client,
    snapshot,
    syncOnStart: options.config.syncOnStart,
    operationQueue
  });

  const toolHandlers = createZenMoneyToolHandlers({
    syncService,
    snapshot,
    suggest: (request) => client.suggest(request),
    writeToolsEnabled: options.config.writeToolsEnabled
  });

  registerZenMoneyTools(server, toolHandlers);
  if (options.config.writeToolsEnabled) {
    const writeService = new ZenMoneyWriteService({
      snapshot,
      client,
      syncService,
      operationQueue
    });
    registerZenMoneyWriteTools(
      server,
      createZenMoneyWriteToolHandlers(writeService)
    );
  }
  registerZenMoneyResources(server, createZenMoneyResourceHandlers({ snapshot }));

  return {
    server,
    snapshot,
    client,
    syncService
  };
}

export type StartServerOptions = {
  config?: ZenMoneyConfig;
  fetch?: FetchLike;
  runtime?: StartRuntime;
  transport?: Transport | Record<string, unknown>;
};

export async function startZenMoneyMcpServer(
  options: StartServerOptions = {}
): Promise<StartRuntime> {
  const runtime =
    options.runtime ??
    createZenMoneyMcpServer({
      config: options.config ?? loadConfigFromEnvironment(),
      fetch: options.fetch
    });

  await runtime.syncService.syncOnStart();
  await runtime.server.connect(options.transport ?? new StdioServerTransport());
  return runtime;
}

type StartRuntime = {
  server: {
    connect: (transport: any) => Promise<void> | void;
  };
  syncService: {
    syncOnStart: () => Promise<unknown>;
  };
};
