# Contributing

## Setup

```sh
pnpm install
cp .env.example .env   # only needed for live calls
pnpm verify
```

`pnpm verify` builds the gateway packages, then runs lint, type checks and tests. CI runs the same command. It makes no provider calls.

Packages import each other from `dist`, so rebuild a package before you test one that depends on it.

## Rules

- Keep files small, with one responsibility. Put logic in packages and keep the apps thin.
- Define each value once. Model IDs live in `packages/sdk/src/models.ts`, and chains live in `packages/core/src/router.ts`. Tool descriptions read from both.
- Fix lint and type errors instead of silencing them. If an exception is needed, say why beside it.
- Cover new behaviour with a test. Tests must not call a provider unless `UAG_RUN_LIVE_TESTS=1` is set.
- In the MCP server, write diagnostics to stderr. stdout carries the protocol.

## Changing a model

1. Edit `packages/sdk/src/models.ts`, and the chains in `packages/core/src/router.ts` if the order changes.
2. Rebuild, then run `pnpm exec tsx examples/model-probe.ts` to check that every model answers.
3. Update the routing tables in `README.md`, `GATEWAY.md` and `apps/mcp/README.md`.

## Commits

Use [Conventional Commits](https://www.conventionalcommits.org), for example `fix(core): abort a hanging model`. Add user-visible changes to `CHANGELOG.md`.
