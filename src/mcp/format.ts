import { ZenMoneyApiError } from "../zenmoney/client.js";

export type JsonToolResult = {
  content: Array<{ type: "text"; text: string }>;
  isError?: boolean;
};

export function jsonResult(data: unknown): JsonToolResult {
  return {
    content: [{ type: "text", text: JSON.stringify(data, null, 2) }]
  };
}

export function errorResult(message: string): JsonToolResult {
  return {
    content: [{ type: "text", text: message }],
    isError: true
  };
}

export function safeErrorMessage(error: unknown): string {
  if (error instanceof ZenMoneyApiError) {
    return error.message;
  }

  if (error instanceof Error && error.message === "ZenMoney cache is not initialized; run zenmoney_sync") {
    return error.message;
  }

  return "ZenMoney API request failed";
}

export async function asToolResult(work: () => Promise<unknown> | unknown): Promise<JsonToolResult> {
  try {
    return jsonResult(await work());
  } catch (error) {
    return errorResult(safeErrorMessage(error));
  }
}

export function assertInitialized(initialized: boolean): void {
  if (!initialized) {
    throw new Error("ZenMoney cache is not initialized; run zenmoney_sync");
  }
}
