#!/usr/bin/env node

import { startZenMoneyMcpServer } from "./server.js";

startZenMoneyMcpServer().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "ZenMoney MCP server failed";
  console.error(message);
  process.exitCode = 1;
});
