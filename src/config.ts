import { config as loadDotEnv } from "dotenv";

export type ZenMoneyConfig = {
  accessToken?: string;
  syncOnStart: boolean;
  apiBaseUrl: string;
  defaultResultLimit: number;
  maxResultLimit: number;
  requestTimeoutMs: number;
  writeToolsEnabled: boolean;
};

export type Env = Record<string, string | undefined>;

const DEFAULT_API_BASE_URL = "https://api.zenmoney.ru/v8";
const DEFAULT_RESULT_LIMIT = 100;
const MAX_RESULT_LIMIT = 500;
const DEFAULT_REQUEST_TIMEOUT_MS = 30000;

export function loadConfig(
  env: Env = process.env,
  argv: readonly string[] = []
): ZenMoneyConfig {
  const defaultResultLimit = parsePositiveInteger(
    "ZENMONEY_DEFAULT_RESULT_LIMIT",
    env.ZENMONEY_DEFAULT_RESULT_LIMIT,
    DEFAULT_RESULT_LIMIT
  );
  const maxResultLimit = parsePositiveInteger(
    "ZENMONEY_MAX_RESULT_LIMIT",
    env.ZENMONEY_MAX_RESULT_LIMIT,
    MAX_RESULT_LIMIT
  );

  if (maxResultLimit < defaultResultLimit) {
    throw new Error(
      "ZENMONEY_MAX_RESULT_LIMIT must be greater than or equal to ZENMONEY_DEFAULT_RESULT_LIMIT"
    );
  }

  const accessToken = normalizeOptionalString(env.ZENMONEY_ACCESS_TOKEN);

  return {
    accessToken,
    syncOnStart: parseBoolean(
      "ZENMONEY_SYNC_ON_START",
      env.ZENMONEY_SYNC_ON_START,
      true
    ),
    apiBaseUrl: normalizeBaseUrl(
      env.ZENMONEY_API_BASE_URL ?? DEFAULT_API_BASE_URL
    ),
    defaultResultLimit,
    maxResultLimit,
    requestTimeoutMs: parsePositiveInteger(
      "ZENMONEY_REQUEST_TIMEOUT_MS",
      env.ZENMONEY_REQUEST_TIMEOUT_MS,
      DEFAULT_REQUEST_TIMEOUT_MS
    ),
    writeToolsEnabled:
      parseBoolean(
        "ZENMONEY_ENABLE_WRITE_TOOLS",
        env.ZENMONEY_ENABLE_WRITE_TOOLS,
        false
      ) || argv.includes("--enable-write-tools")
  };
}

export function loadConfigFromEnvironment(
  argv: readonly string[] = process.argv.slice(2)
): ZenMoneyConfig {
  loadDotEnv();
  return loadConfig(process.env, argv);
}

function normalizeOptionalString(value: string | undefined): string | undefined {
  const normalized = value?.trim();
  return normalized ? normalized : undefined;
}

function normalizeBaseUrl(value: string): string {
  const normalized = value.trim();
  if (!normalized) {
    throw new Error("ZENMONEY_API_BASE_URL must not be empty");
  }

  return normalized.replace(/\/+$/, "");
}

function parseBoolean(
  name: string,
  value: string | undefined,
  defaultValue: boolean
): boolean {
  if (value === undefined || value.trim() === "") {
    return defaultValue;
  }

  const normalized = value.trim().toLowerCase();
  if (normalized === "true" || normalized === "1") {
    return true;
  }

  if (normalized === "false" || normalized === "0") {
    return false;
  }

  throw new Error(`${name} must be true or false`);
}

function parsePositiveInteger(
  name: string,
  value: string | undefined,
  defaultValue: number
): number {
  if (value === undefined || value.trim() === "") {
    return defaultValue;
  }

  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`${name} must be a positive integer`);
  }

  return parsed;
}
