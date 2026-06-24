import { z } from "zod";
import type { JsonToolResult } from "../format.js";
import { errorResult, jsonResult, safeErrorMessage } from "../format.js";

export type UpdateArgs = {
  id: string;
  expectedChanged: number;
  patch: Record<string, unknown>;
};

export type DeleteArgs = {
  id: string;
  expectedChanged: number;
};

export const expectedChangedSchema = z.number().int().nonnegative();
export const patchSchema = z.record(z.unknown());
export const rawEntitySchema = z.record(z.unknown());
export const idExpectedSchema = {
  id: z.string(),
  expectedChanged: expectedChangedSchema
};
export const updateSchema = {
  ...idExpectedSchema,
  patch: patchSchema
};

export async function asWriteToolResult(work: () => Promise<unknown>): Promise<JsonToolResult> {
  try {
    const result = await work();
    if (
      typeof result === "object" &&
      result !== null &&
      "status" in result &&
      (result as { status?: unknown }).status === "conflict"
    ) {
      return {
        ...jsonResult(result),
        isError: true
      };
    }

    return jsonResult(result);
  } catch (error) {
    return errorResult(safeErrorMessage(error));
  }
}

export function formatValidationError(error: z.ZodError): string {
  return error.issues
    .map((issue) => {
      const path = issue.path.join(".");
      return path ? `${path}: ${issue.message}` : issue.message;
    })
    .join("; ");
}
