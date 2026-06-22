import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const packageJson = JSON.parse(readFileSync("package.json", "utf8")) as {
  name?: string;
  files?: string[];
  license?: string;
  keywords?: string[];
  publishConfig?: Record<string, string>;
  repository?: { type?: string; url?: string };
  homepage?: string;
  bugs?: { url?: string };
  scripts?: Record<string, string>;
  bin?: Record<string, string>;
};

const readme = readFileSync("README.md", "utf8");
const mcpConfigExample = readFileSync("mcp-config.example.json", "utf8");
const gitignore = readFileSync(".gitignore", "utf8");
const licenseText = existsSync("LICENSE") ? readFileSync("LICENSE", "utf8") : "";

describe("publication readiness", () => {
  it("uses the non-conflicting scoped npm identity", () => {
    expect(packageJson.name).toBe("@nonnname/zenmoney-mcp");
    expect(packageJson.publishConfig).toEqual({ access: "public" });
  });

  it("publishes only runtime files and public examples", () => {
    expect(packageJson.files).toEqual([
      "dist/",
      "README.md",
      "LICENSE",
      ".env.example",
      "mcp-config.example.json"
    ]);
  });

  it("keeps local secrets and internal agent artifacts out of public git", () => {
    expect(gitignore).toContain(".env");
    expect(gitignore).toContain(".env.*");
    expect(gitignore).toContain("!.env.example");
    expect(gitignore).toContain(".npmrc");
    expect(gitignore).toContain("*.tgz");
    expect(gitignore).toContain(".DS_Store");
    expect(gitignore).toContain("docs/superpowers/");
  });

  it("runs verification and build hooks before publishing", () => {
    expect(packageJson.scripts).toMatchObject({
      prepack: "npm run build",
      prepublishOnly: "npm test"
    });
  });

  it("declares MIT licensing explicitly", () => {
    expect(packageJson.license).toBe("MIT");
    expect(licenseText).toContain("MIT License");
    expect(licenseText).toContain("Copyright (c) 2026 nonnname");
  });

  it("documents that this is an unofficial ZenMoney integration", () => {
    expect(readme).toContain("This is an unofficial project");
    expect(readme).toContain("not affiliated with, endorsed by, or sponsored by ZenMoney");
    expect(readme).toContain("complying with ZenMoney terms");
  });

  it("points package metadata at the planned GitHub repository", () => {
    expect(packageJson.repository).toEqual({
      type: "git",
      url: "git+https://github.com/nonnname/zenmoney-mcp.git"
    });
    expect(packageJson.homepage).toBe("https://github.com/nonnname/zenmoney-mcp#readme");
    expect(packageJson.bugs).toEqual({
      url: "https://github.com/nonnname/zenmoney-mcp/issues"
    });
    expect(packageJson.keywords).toEqual([
      "mcp",
      "zenmoney",
      "finance",
      "personal-finance",
      "readonly"
    ]);
  });

  it("documents the published CLI command for MCP clients", () => {
    expect(packageJson.bin?.["zenmoney-mcp"]).toBe("dist/index.js");
    expect(readme).toContain('"command": "npx"');
    expect(readme).toContain('"args": ["-y", "@nonnname/zenmoney-mcp"]');
    expect(mcpConfigExample).toContain('"command": "npx"');
    expect(mcpConfigExample).toContain('"args": ["-y", "@nonnname/zenmoney-mcp"]');
  });
});
