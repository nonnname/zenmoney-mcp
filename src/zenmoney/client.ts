import type {
  ZenMoneyDiff,
  ZenMoneySuggestRequest,
  ZenMoneySuggestResponse
} from "./types.js";

export type FetchLike = (
  input: string | URL,
  init?: RequestInit
) => Promise<Response>;

export type ZenMoneyClientOptions = {
  accessToken?: string;
  allowMutatingDiff?: boolean;
  baseUrl: string;
  requestTimeoutMs: number;
  fetch?: FetchLike;
};

const READONLY_DIFF_REQUEST_KEYS = new Set([
  "currentClientTimestamp",
  "serverTimestamp"
]);

const READONLY_DIFF_MUTATION_ERROR =
  "ZenMoney diff mutations are disabled in readonly mode";

export class ZenMoneyApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
    readonly cause?: unknown
  ) {
    super(message);
    this.name = "ZenMoneyApiError";
  }
}

export class ZenMoneyClient {
  private readonly accessToken?: string;
  private readonly allowMutatingDiff: boolean;
  private readonly baseUrl: string;
  private readonly requestTimeoutMs: number;
  private readonly fetch: FetchLike;

  constructor(options: ZenMoneyClientOptions) {
    this.accessToken = options.accessToken;
    this.allowMutatingDiff = options.allowMutatingDiff ?? false;
    this.baseUrl = options.baseUrl.replace(/\/+$/, "");
    this.requestTimeoutMs = options.requestTimeoutMs;
    this.fetch = options.fetch ?? globalThis.fetch.bind(globalThis);
  }

  async diff(request: Partial<ZenMoneyDiff> & { serverTimestamp: number }): Promise<ZenMoneyDiff> {
    if (!this.allowMutatingDiff) {
      assertReadonlyDiffRequest(request);
    }

    return this.postJson<ZenMoneyDiff>("/diff/", request);
  }

  async suggest(request: ZenMoneySuggestRequest): Promise<ZenMoneySuggestResponse> {
    return this.postJson<ZenMoneySuggestResponse>("/suggest/", request);
  }

  private async postJson<T>(path: string, body: unknown): Promise<T> {
    if (!this.accessToken) {
      throw new ZenMoneyApiError("ZENMONEY_ACCESS_TOKEN is not set");
    }

    const controller = new AbortController();
    let timedOut = false;
    const timeout = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, this.requestTimeoutMs);

    try {
      const response = await this.fetch(`${this.baseUrl}${path}`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.accessToken}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify(body),
        signal: controller.signal
      });

      if (!response.ok) {
        throw this.apiStatusError(response.status);
      }

      return (await response.json()) as T;
    } catch (error) {
      if (error instanceof ZenMoneyApiError) {
        throw error;
      }

      if (timedOut || isAbortError(error)) {
        throw new ZenMoneyApiError("ZenMoney API request timed out", undefined, error);
      }

      throw new ZenMoneyApiError("ZenMoney API request failed", undefined, error);
    } finally {
      clearTimeout(timeout);
    }
  }

  private apiStatusError(status: number): ZenMoneyApiError {
    if (status === 401) {
      return new ZenMoneyApiError(
        "ZenMoney API returned 401; check ZENMONEY_ACCESS_TOKEN",
        status
      );
    }

    return new ZenMoneyApiError(`ZenMoney API request failed with status ${status}`, status);
  }
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

function assertReadonlyDiffRequest(
  request: Partial<ZenMoneyDiff> & { serverTimestamp: number }
): void {
  for (const key of Object.keys(request)) {
    if (!READONLY_DIFF_REQUEST_KEYS.has(key)) {
      throw new ZenMoneyApiError(READONLY_DIFF_MUTATION_ERROR);
    }
  }
}
