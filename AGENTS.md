# AGENTS.md

## Project

Read-only MCP server for ZenMoney. It syncs ZenMoney data into process memory and exposes it through MCP tools and resources.

## Commands

- Install: `npm install`
- Test: `npm test`
- Build: `npm run build`
- Publish check: `npm publish --dry-run`

Run `npm test` and `npm run build` before proposing code changes.

## Privacy And Safety

- Never commit `.env`, `.npmrc`, tokens, API responses, financial records, or local cache files.
- Do not add disk persistence for ZenMoney data without an explicit design review.
- Do not log access tokens, full API request bodies, full API responses, or financial records.
- This server is read-only. Do not add create, update, or delete ZenMoney tools unless explicitly requested and gated by configuration.

## Package

- Package name: `@nonnname/zenmoney-mcp`
- CLI bin: `zenmoney-mcp`
- Runtime entrypoint: `dist/index.js`
- Source entrypoint: `src/index.ts`

## Release Checklist

- `npm test`
- `npm run build`
- `npm audit --omit=dev`
- `npm pack --dry-run --json`
- `npm publish --dry-run`
