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
const contributing = existsSync("CONTRIBUTING.md")
  ? readFileSync("CONTRIBUTING.md", "utf8")
  : "";
const mcpConfigExample = readFileSync("mcp-config.example.json", "utf8");
const gitignore = readFileSync(".gitignore", "utf8");
const licenseText = existsSync("LICENSE") ? readFileSync("LICENSE", "utf8") : "";
const releaseWorkflow = existsSync(".github/workflows/release.yml")
  ? readFileSync(".github/workflows/release.yml", "utf8")
  : "";

describe("publication readiness", () => {
  it("uses the non-conflicting scoped npm identity", () => {
    expect(packageJson.name).toBe("@nonnname/zenmoney-mcp");
    expect(packageJson.publishConfig).toEqual({ access: "public" });
  });

  it("publishes only runtime files and public examples", () => {
    expect(packageJson.files).toEqual([
      "dist/",
      "README.md",
      "CHANGELOG.md",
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

  it("defines a tag-based Trusted Publishing release workflow", () => {
    expect(releaseWorkflow).toContain("tags:");
    expect(releaseWorkflow).toContain('- "v*"');
    expect(releaseWorkflow).toContain("id-token: write");
    expect(releaseWorkflow).toContain("contents: write");
    expect(releaseWorkflow).toContain("node-version: 24");
    expect(releaseWorkflow).toContain("package-manager-cache: false");
    expect(releaseWorkflow).toContain("npm ci");
    expect(releaseWorkflow).toContain("npm test");
    expect(releaseWorkflow).toContain("npm run build");
    expect(releaseWorkflow).toContain("npm audit --omit=dev");
    expect(releaseWorkflow).toContain("npm pack --dry-run --json");
    expect(releaseWorkflow).toContain("${GITHUB_REF_NAME#v}");
    expect(releaseWorkflow).toContain("npm publish");
    expect(releaseWorkflow).toContain("gh release create");
    expect(releaseWorkflow).toContain("--generate-notes");
    expect(releaseWorkflow).toContain("--verify-tag");
    expect(releaseWorkflow).not.toContain("NPM_TOKEN");
    expect(releaseWorkflow).not.toContain("NODE_AUTH_TOKEN");
  });

  it("keeps maintainer release instructions out of the user README", () => {
    expect(readme).not.toContain("## Verification");
    expect(readme).not.toContain("Release commands:");
    expect(readme).not.toContain("npm version patch");
    expect(readme).toContain("CONTRIBUTING.md");
    expect(contributing).toContain("## Local Verification");
    expect(contributing).toContain("npm test");
    expect(contributing).toContain("npm run build");
    expect(contributing).toContain("## Releasing");
    expect(contributing).toContain("npm Trusted Publishing");
    expect(contributing).toContain("Workflow filename: `release.yml`");
    expect(contributing).toContain("npm version patch");
    expect(contributing).toContain("git push --tags");
  });
});
