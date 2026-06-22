import { describe, expect, it, vi } from "vitest";
import { createZenMoneyMcpServer, startZenMoneyMcpServer } from "../src/server.js";
import type { ZenMoneyConfig } from "../src/config.js";

describe("server wiring", () => {
  it("constructs a server and registers tools and resources", () => {
    const server = fakeServer();

    const runtime = createZenMoneyMcpServer({
      config: testConfig(),
      server,
      fetch: vi.fn()
    });

    expect(runtime.snapshot.getStatus().initialized).toBe(false);
    expect(server.registerTool).toHaveBeenCalled();
    expect(server.registerResource).toHaveBeenCalled();
  });

  it("does not register write tools when opt-in is disabled", () => {
    const server = fakeServer();

    createZenMoneyMcpServer({
      config: { ...testConfig(), writeToolsEnabled: false },
      server,
      fetch: vi.fn()
    });

    const toolNames = server.registerTool.mock.calls.map((call) => call[0]);
    expect(toolNames).not.toContain("zenmoney_create_transaction");
    expect(toolNames.some((name) => String(name).startsWith("zenmoney_create_"))).toBe(false);
    expect(toolNames.some((name) => String(name).startsWith("zenmoney_update_"))).toBe(false);
    expect(toolNames.some((name) => String(name).startsWith("zenmoney_delete_"))).toBe(false);
  });

  it("creates a readonly client by default and sync sends no mutation fields", async () => {
    const server = fakeServer();
    const fetch = vi.fn().mockResolvedValue(jsonResponse({ serverTimestamp: 42 }));

    const runtime = createZenMoneyMcpServer({
      config: { ...testConfig(), writeToolsEnabled: false },
      server,
      fetch
    });

    await runtime.syncService.sync({ full: true });

    const toolNames = server.registerTool.mock.calls.map((call) => call[0]);
    expect(toolNames.some((name) => String(name).startsWith("zenmoney_create_"))).toBe(false);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(Object.keys(JSON.parse(String(fetch.mock.calls[0]?.[1]?.body))).sort()).toEqual([
      "currentClientTimestamp",
      "serverTimestamp"
    ]);
  });

  it("registers write tools when opt-in is enabled", () => {
    const server = fakeServer();

    createZenMoneyMcpServer({
      config: { ...testConfig(), writeToolsEnabled: true },
      server,
      fetch: vi.fn()
    });

    expect(server.registerTool.mock.calls.map((call) => call[0])).toContain(
      "zenmoney_create_transaction"
    );
    expect(server.registerTool.mock.calls.map((call) => call[0])).toContain(
      "zenmoney_delete_reminder_marker"
    );
  });

  it("creates a mutating diff client when write tools are enabled", async () => {
    const fetch = vi.fn().mockResolvedValue(jsonResponse({ serverTimestamp: 42 }));
    const runtime = createZenMoneyMcpServer({
      config: { ...testConfig(), writeToolsEnabled: true },
      server: fakeServer(),
      fetch
    });

    await runtime.client.diff({
      serverTimestamp: 0,
      transaction: [{ id: "tx-1" }]
    });

    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("runs startup sync before connecting transport", async () => {
    const events: string[] = [];
    const runtime = {
      server: {
        connect: vi.fn(async () => {
          events.push("connect");
        })
      },
      syncService: {
        syncOnStart: vi.fn(async () => {
          events.push("sync");
        })
      }
    };

    await startZenMoneyMcpServer({ runtime, transport: {} });

    expect(events).toEqual(["sync", "connect"]);
  });

  it("continues connecting when startup sync resolves with a safe failure status", async () => {
    const runtime = {
      server: {
        connect: vi.fn()
      },
      syncService: {
        syncOnStart: vi.fn().mockResolvedValue({
          initialized: false,
          lastSyncError: "ZENMONEY_ACCESS_TOKEN is not set"
        })
      }
    };

    await startZenMoneyMcpServer({ runtime, transport: {} });

    expect(runtime.server.connect).toHaveBeenCalledWith({});
  });
});

function fakeServer() {
  return {
    registerTool: vi.fn(),
    registerResource: vi.fn(),
    connect: vi.fn()
  };
}

function testConfig(): ZenMoneyConfig {
  return {
    accessToken: "token",
    syncOnStart: false,
    apiBaseUrl: "https://api.example/v8",
    defaultResultLimit: 100,
    maxResultLimit: 500,
    requestTimeoutMs: 1000,
    writeToolsEnabled: false
  };
}

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json" }
  });
}
