import { describe, expect, it } from "vitest";
import { loadConfig } from "../src/config.js";

describe("loadConfig", () => {
  it("applies safe defaults while allowing a missing access token", () => {
    const config = loadConfig({});

    expect(config.accessToken).toBeUndefined();
    expect(config.syncOnStart).toBe(true);
    expect(config.apiBaseUrl).toBe("https://api.zenmoney.ru/v8");
    expect(config.defaultResultLimit).toBe(100);
    expect(config.maxResultLimit).toBe(500);
    expect(config.requestTimeoutMs).toBe(30000);
    expect(config.writeToolsEnabled).toBe(false);
  });

  it("parses all supported environment variables", () => {
    const config = loadConfig({
      ZENMONEY_ACCESS_TOKEN: "token-123",
      ZENMONEY_SYNC_ON_START: "false",
      ZENMONEY_API_BASE_URL: "https://example.test/api/",
      ZENMONEY_DEFAULT_RESULT_LIMIT: "25",
      ZENMONEY_MAX_RESULT_LIMIT: "50",
      ZENMONEY_REQUEST_TIMEOUT_MS: "1500"
    });

    expect(config).toEqual({
      accessToken: "token-123",
      syncOnStart: false,
      apiBaseUrl: "https://example.test/api",
      defaultResultLimit: 25,
      maxResultLimit: 50,
      requestTimeoutMs: 1500,
      writeToolsEnabled: false
    });
  });

  it("enables write tools through environment", () => {
    const config = loadConfig({
      ZENMONEY_ENABLE_WRITE_TOOLS: "true"
    });

    expect(config.writeToolsEnabled).toBe(true);
  });

  it("enables write tools through launch args", () => {
    const config = loadConfig({}, ["--enable-write-tools"]);

    expect(config.writeToolsEnabled).toBe(true);
  });

  it("rejects an invalid write tools boolean", () => {
    expect(() =>
      loadConfig({ ZENMONEY_ENABLE_WRITE_TOOLS: "yes" })
    ).toThrow("ZENMONEY_ENABLE_WRITE_TOOLS must be true or false");
  });

  it("rejects an invalid boolean", () => {
    expect(() =>
      loadConfig({ ZENMONEY_SYNC_ON_START: "sometimes" })
    ).toThrow("ZENMONEY_SYNC_ON_START must be true or false");
  });

  it("rejects invalid positive integers", () => {
    expect(() =>
      loadConfig({ ZENMONEY_DEFAULT_RESULT_LIMIT: "0" })
    ).toThrow("ZENMONEY_DEFAULT_RESULT_LIMIT must be a positive integer");

    expect(() =>
      loadConfig({ ZENMONEY_REQUEST_TIMEOUT_MS: "1.5" })
    ).toThrow("ZENMONEY_REQUEST_TIMEOUT_MS must be a positive integer");
  });

  it("rejects a max result limit smaller than the default result limit", () => {
    expect(() =>
      loadConfig({
        ZENMONEY_DEFAULT_RESULT_LIMIT: "100",
        ZENMONEY_MAX_RESULT_LIMIT: "50"
      })
    ).toThrow("ZENMONEY_MAX_RESULT_LIMIT must be greater than or equal to ZENMONEY_DEFAULT_RESULT_LIMIT");
  });
});
