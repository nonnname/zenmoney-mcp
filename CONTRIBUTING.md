# Contributing

## Local Verification

Mocked tests do not need a real ZenMoney token:

```bash
npm test
npm run build
```

Run the publish preview before release-related changes:

```bash
npm audit --omit=dev
npm pack --dry-run --json
```

## Releasing

Releases are tag-based. Use `npm version` locally so `package.json`, `package-lock.json`, the version commit, and the `vX.Y.Z` tag stay in sync.

Before the first release, configure npm Trusted Publishing for this package:

- Publisher: GitHub Actions
- Owner/user: `nonnname`
- Repository: `zenmoney-mcp`
- Workflow filename: `release.yml`
- Allowed action: `npm publish`

Release commands:

```bash
npm test
npm run build
npm audit --omit=dev
npm pack --dry-run --json
npm version patch
git push
git push --tags
```

Use `npm version minor` or `npm version major` when the release scope requires it.

The `Release` GitHub Actions workflow publishes to npm through Trusted Publishing and creates a GitHub Release for the same tag. After it completes, verify the package through an MCP client or with `npx -y @nonnname/zenmoney-mcp`.
