import type { ZodTypeAny } from "zod";

export type ToolRegistrar = {
  registerTool(
    name: string,
    config: Record<string, unknown>,
    callback: (...args: any[]) => unknown
  ): unknown;
};

export type ToolDefinition = {
  name: string;
  title: string;
  description: string;
  inputSchema: Record<string, unknown> | ZodTypeAny;
  handler: (...args: any[]) => unknown;
};

export function registerToolDefinitions(
  server: ToolRegistrar,
  definitions: ToolDefinition[]
): void {
  for (const definition of definitions) {
    server.registerTool(
      definition.name,
      {
        title: definition.title,
        description: definition.description,
        inputSchema: definition.inputSchema
      },
      definition.handler
    );
  }
}
