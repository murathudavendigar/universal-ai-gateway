# MCP

Model Context Protocol server for Universal AI Gateway.

This package exposes the gateway to stdio-based MCP clients such as Cursor and the MCP inspector.

## Tools

| Tool | Purpose |
|------|---------|
| `health` | Checks API keys and live model lists; names models a provider no longer offers |
| `list_routing` | Intent→model chains, known model IDs, and when to use `specific_model` |
| `delegate_task` | Sends a coding or reasoning task to a downstream model |
| `get_session_stats` | Returns session-level delegation counters |
| `get_task_result` | Polls a prior `request_id` after timeout or while pending |

### Intent → auto-route (see also `list_routing`)

| Intent | Chain |
|--------|--------|
| `coding` | GPT-OSS 120B → Nemotron Ultra 550B → Inkling 2 Small |
| `reasoning` | Nemotron Ultra 550B → Inkling 2 Small → GPT-OSS 120B |

Prefer omitting `specific_model`. Call `list_routing` when unsure. A model set with `specific_model` runs on its own provider and does not fall back.

`failed_attempts` in the result lists the models that failed before the answer, each with `provider`, `model`, `ms` and `error`.

## Environment

At least one provider API key is required:

| Variable | Required | Description |
|----------|----------|-------------|
| `OPENROUTER_API_KEY` | One of two | OpenRouter provider key |
| `NVIDIA_API_KEY` | One of two | NVIDIA provider key |
| `UAG_DELEGATE_TIMEOUT_MS` | No | Delegate timeout in ms (default: `300000` / 5 min) |
| `UAG_ATTEMPT_TIMEOUT_MS` | No | How long one model may take to answer before the next is tried (default: `120000`) |
| `UAG_DATA_DIR` | No | Where task history is stored as `tasks.json` (default: `~/.uag`) |
| `UAG_PERSIST_TASKS` | No | Set to `0` to keep task history in memory only |

If keys are not already in the environment, the server falls back to `./.env` in the current working directory.

## Cursor setup

Prefer copying [`.cursor/mcp.json.example`](../../.cursor/mcp.json.example) to a local `.cursor/mcp.json` (gitignored). Or add this to your user MCP config:

```json
{
  "mcpServers": {
    "universal-ai-gateway": {
      "command": "node",
      "args": ["/absolute/path/to/universal-ai-gateway/apps/mcp/dist/index.js"],
      "env": {
        "OPENROUTER_API_KEY": "your-key",
        "NVIDIA_API_KEY": "your-key"
      }
    }
  }
}
```

For local development without building:

```json
{
  "mcpServers": {
    "universal-ai-gateway": {
      "command": "pnpm",
      "args": ["--dir", "/absolute/path/to/universal-ai-gateway/apps/mcp", "dev"],
      "env": {
        "OPENROUTER_API_KEY": "your-key",
        "NVIDIA_API_KEY": "your-key"
      }
    }
  }
}
```

## Example calls

Delegate a coding task:

```json
{
  "prompt": "Write a TypeScript function that reverses a string.",
  "intent": "coding"
}
```

Delegate with a system prompt and generation limits:

```json
{
  "prompt": "Write a debounce utility.",
  "system": "Reply with a single TypeScript code block, no prose.",
  "intent": "coding",
  "temperature": 0.2,
  "max_tokens": 1024
}
```

`prompt` is optional when `messages` (an array of `{role, content}`) is supplied, e.g. for few-shot examples or follow-ups.

Delegate with an explicit model:

```json
{
  "prompt": "Summarize the trade-offs between mutexes and semaphores.",
  "intent": "reasoning",
  "specific_model": "nvidia/nemotron-3-ultra-550b-a55b"
}
```

Poll after timeout:

```json
{
  "request_id": "the-id-returned-by-delegate_task"
}
```

## Development

```sh
pnpm install
pnpm build
pnpm --dir apps/mcp dev
pnpm vitest run apps/mcp/src
UAG_RUN_LIVE_TESTS=1 pnpm vitest run apps/mcp/src/live.integration.test.ts
```

## Notes

- `tokens_saved` is an approximation based on downstream provider usage, not a direct measurement against the primary assistant model.
- `delegate_task` supports `request_id` idempotency and background completion after timeout.
- Task history persists to `tasks.json` (mode `0600`), so `get_task_result` and `request_id` replay survive restarts. Tasks still in flight when the server stopped are reported as `error` (interrupted).
- Empty or content-filtered downstream responses are treated as failures and fall through to the next model in the chain.
- Providers that fail a periodic health check are deferred to the end of the fallback chain (see `unhealthy_providers` in `list_routing`).
- Downstream models may take several minutes. While waiting, the server emits MCP progress/log updates every 15 seconds.
- Input moderation blocks obvious prompt-injection and credential-leak patterns before dispatch.
