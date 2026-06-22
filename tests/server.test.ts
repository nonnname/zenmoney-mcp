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
