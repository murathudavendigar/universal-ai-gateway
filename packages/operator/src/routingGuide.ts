import { Router, type RoutePlan, type TaskType } from "@uag/core";
import { MODEL_LABELS, NVIDIA_MODELS, OPENROUTER_MODELS } from "@uag/sdk/models";

/** Task types the router knows about (MCP may expose a subset on delegate_task). */
export const ROUTABLE_TASK_TYPES: TaskType[] = [
  "chat",
  "coding",
  "reasoning",
  "documentation",
  "review",
];

const defaultRouter = new Router();

const labels: Readonly<Record<string, string>> = MODEL_LABELS;

function chainIds(task: TaskType): string[] {
  return defaultRouter.route({ task }).map((plan) => `${plan.providerId}:${plan.model}`);
}

function chainLabels(task: TaskType): string {
  return defaultRouter
    .route({ task })
    .map((plan: RoutePlan) => labels[plan.model] ?? plan.model)
    .join(" → ");
}

const DEFAULT_CHAINS = Object.fromEntries(
  ROUTABLE_TASK_TYPES.map((task) => [task, chainIds(task)])
) as Record<TaskType, string[]>;

/**
 * Human/agent-facing guidance embedded in MCP tool descriptions and list_routing.
 * Chains and model names are read from the router, so they cannot drift from it.
 */
export const ROUTING_GUIDANCE = {
  intent_choice: {
    coding:
      "Code generation drafts: functions, snippets, algorithms, refactors that do not need live repo context.",
    reasoning:
      "Analysis, comparisons, trade-offs, debugging hypotheses, math — no file edits required.",
  },
  default_chains: DEFAULT_CHAINS,
  specific_model_policy:
    "Omit specific_model and let the gateway auto-route unless you have a clear reason. " +
    "Use specific_model to force a known-good ID from list_routing: " +
    `${OPENROUTER_MODELS.GPT_OSS} (fast coding via OpenRouter), ` +
    `${NVIDIA_MODELS.INKLING_SMALL} (balanced), ` +
    `${NVIDIA_MODELS.NEMOTRON_ULTRA} (hard reasoning). ` +
    "Do not invent model IDs — only use models returned by list_routing.",
  latency_note:
    "Downstream models are often slow on large prompts (can take minutes). " +
    "Prefer primary model for small or urgent work. On timeout, poll get_task_result with the returned request_id.",
} as const;

export const SPECIFIC_MODEL_DESCRIPTION =
  "Optional override. Prefer omitting (auto-route). Only set to a model ID from list_routing " +
  `(e.g. ${OPENROUTER_MODELS.GPT_OSS} for coding speed, ${NVIDIA_MODELS.NEMOTRON_ULTRA} for hard reasoning). ` +
  "It runs on that model's own provider and does not fall back to another model. " +
  "Do not invent IDs.";

export const DELEGATE_TASK_TOOL_DESCRIPTION =
  "Delegate a self-contained coding or reasoning draft to a downstream model to save primary tokens. " +
  "Do NOT use for repo-aware bug fixes, small edits, or anything needing live file context — handle those yourself. " +
  "Intent: coding = code/snippets/algorithms; reasoning = analysis/trade-offs/math. " +
  "Default: omit specific_model (auto-route). " +
  `coding chain: ${chainLabels("coding")}; reasoning chain: ${chainLabels("reasoning")}. ` +
  "Call list_routing first if unsure which models exist or which chain applies. " +
  "Optional: system (role/format constraints), messages (multi-turn/few-shot, replaces prompt), temperature, max_tokens. " +
  "failed_attempts in the result lists models that failed before the answer. " +
  "On timeout poll get_task_result with request_id.";

export interface RoutingSource {
  route(request: { task: TaskType }): Array<{ providerId: string; model: string }>;
  listRoutableModels(): string[];
}

export interface ListRoutingDeps {
  router: RoutingSource;
  knownModels?: ReadonlySet<string>;
  /** Providers currently preferred-skipped (optional). */
  unhealthyProviders?: () => ReadonlySet<string>;
}

export function createListRoutingHandler(deps: ListRoutingDeps) {
  return async function listRouting(): Promise<string> {
    const unhealthy = deps.unhealthyProviders?.() ?? new Set<string>();

    const chains = ROUTABLE_TASK_TYPES.map((task) => ({
      task,
      plans: deps.router.route({ task }).map((plan) => ({
        providerId: plan.providerId,
        model: plan.model,
        deferred: unhealthy.has(plan.providerId),
      })),
      mcp_delegate_supported: task === "coding" || task === "reasoning",
    }));

    const models = deps.knownModels
      ? [...deps.knownModels].sort()
      : deps.router.listRoutableModels();

    return JSON.stringify({
      status: "success",
      guidance: ROUTING_GUIDANCE,
      chains,
      models,
      routable_models: deps.router.listRoutableModels(),
      unhealthy_providers: [...unhealthy],
      message:
        "Use intent coding|reasoning on delegate_task. Prefer auto-route; " +
        "set specific_model only from the models list when you need speed, strength, or a retry.",
    });
  };
}
