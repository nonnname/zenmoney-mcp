import { describe, expect, it, vi } from "vitest";
import {
  ZenMoneyApiError,
  ZenMoneyClient,
  type FetchLike
} from "../src/zenmoney/client.js";

describe("ZenMoneyClient", () => {
  it("posts diff requests with bearer authorization", async () => {
    const fetch = vi.fn<FetchLike>().mockResolvedValue(jsonResponse({ serverTimestamp: 42 }));
    const client = new ZenMoneyClient({
      accessToken: "secret-token",
      baseUrl: "https://api.example/v8/",
      fetch,
      requestTimeoutMs: 1000
    });

    const result = await client.diff({
      currentClientTimestamp: 10,
      serverTimestamp: 0
    });

    expect(result).toEqual({ serverTimestamp: 42 });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0]?.[0]).toBe("https://api.example/v8/diff/");
    expect(fetch.mock.calls[0]?.[1]).toMatchObject({
      method: "POST",
      headers: {
        Authorization: "Bearer secret-token",
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        currentClientTimestamp: 10,
        serverTimestamp: 0
      })
    });
  });

  it("rejects readonly diff requests with transaction payloads before fetch", async () => {
    const fetch = vi.fn<FetchLike>();
    const client = new ZenMoneyClient({
      accessToken: "secret-token",
      baseUrl: "https://api.example/v8",
      fetch,
      requestTimeoutMs: 1000
    });

    await expect(
      client.diff({
        serverTimestamp: 0,
        transaction: [{ id: "tx-1" }]
      })
    ).rejects.toThrow("ZenMoney diff mutations are disabled in readonly mode");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("rejects readonly diff requests with deletion payloads before fetch", async () => {
    const fetch = vi.fn<FetchLike>();
    const client = new ZenMoneyClient({
      accessToken: "secret-token",
      baseUrl: "https://api.example/v8",
      fetch,
      requestTimeoutMs: 1000
    });

    await expect(
      client.diff({
        serverTimestamp: 0,
        deletion: [{ id: "account-1", object: "account" }]
      })
    ).rejects.toThrow("ZenMoney diff mutations are disabled in readonly mode");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("allows mutation diff requests when mutating diff is enabled", async () => {
    const fetch = vi.fn<FetchLike>().mockResolvedValue(jsonResponse({ serverTimestamp: 42 }));
    const client = new ZenMoneyClient({
      accessToken: "secret-token",
      allowMutatingDiff: true,
      baseUrl: "https://api.example/v8",
      fetch,
      requestTimeoutMs: 1000
    });

    await client.diff({
      currentClientTimestamp: 10,
      serverTimestamp: 0,
      transaction: [{ id: "tx-1" }]
    });

    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0]?.[1]?.body).toBe(
      JSON.stringify({
        currentClientTimestamp: 10,
        serverTimestamp: 0,
        transaction: [{ id: "tx-1" }]
      })
    );
  });

  it("posts suggest requests", async () => {
    const fetch = vi
      .fn<FetchLike>()
      .mockResolvedValue(jsonResponse({ payee: "МакДональдс" }));
    const client = new ZenMoneyClient({
      accessToken: "secret-token",
      baseUrl: "https://api.example/v8",
      fetch,
      requestTimeoutMs: 1000
    });

    const result = await client.suggest({ payee: "McDonalds" });

    expect(result).toEqual({ payee: "МакДональдс" });
    expect(fetch.mock.calls[0]?.[0]).toBe("https://api.example/v8/suggest/");
    expect(fetch.mock.calls[0]?.[1]?.body).toBe(JSON.stringify({ payee: "McDonalds" }));
  });

  it("requires an access token before making API calls", async () => {
    const fetch = vi.fn<FetchLike>();
    const client = new ZenMoneyClient({
      baseUrl: "https://api.example/v8",
      fetch,
      requestTimeoutMs: 1000
    });

    await expect(client.diff({ serverTimestamp: 0 })).rejects.toThrow(
      "ZENMONEY_ACCESS_TOKEN is not set"
    );
    expect(fetch).not.toHaveBeenCalled();
  });

  it("sanitizes unauthorized API failures", async () => {
    const fetch = vi
      .fn<FetchLike>()
      .mockResolvedValue(textResponse(401, "token secret-token is invalid"));
    const client = new ZenMoneyClient({
      accessToken: "secret-token",
      baseUrl: "https://api.example/v8",
      fetch,
      requestTimeoutMs: 1000
    });

    await expect(client.diff({ serverTimestamp: 0 })).rejects.toThrow(
      "ZenMoney API returned 401; check ZENMONEY_ACCESS_TOKEN"
    );
  });

  it("aborts requests that exceed the timeout", async () => {
    const fetch = vi.fn<FetchLike>().mockImplementation((_url, init) => {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          reject(new DOMException("aborted", "AbortError"));
        });
      });
    });
    const client = new ZenMoneyClient({
      accessToken: "secret-token",
      baseUrl: "https://api.example/v8",
      fetch,
      requestTimeoutMs: 1
    });

    await expect(client.diff({ serverTimestamp: 0 })).rejects.toThrow(
      "ZenMoney API request timed out"
    );
  });
});

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json" }
  });
}

function textResponse(status: number, body: string): Response {
  return new Response(body, { status });
}
