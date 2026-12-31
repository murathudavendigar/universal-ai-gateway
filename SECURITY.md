# Security

Please report vulnerabilities privately through
[GitHub security advisories](https://github.com/murathudavendigar/universal-ai-gateway/security/advisories/new),
not in a public issue. Include the steps to reproduce and the affected package.

## What to know before you run it

- API keys are read from the environment or a local `.env` file, which git ignores.
- Prompts are sent to OpenRouter or NVIDIA. Do not delegate secrets or private data.
- The input screen blocks common credential and prompt-injection patterns. It is a heuristic, not a guarantee.
- The MCP server stores task history, including prompt previews and answers, in `~/.uag/tasks.json`. Set `UAG_PERSIST_TASKS=0` to turn this off.
- The web console's API is open unless `UAG_WEB_TOKEN` is set. Set it for any public deployment.
