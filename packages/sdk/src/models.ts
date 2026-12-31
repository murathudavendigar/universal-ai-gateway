/**
 * The only place that names downstream models. Router, provider adapters and
 * the MCP guidance all read from here. List only IDs that answer live chat
 * requests: `pnpm exec tsx examples/model-probe.ts` checks them.
 */
export const NVIDIA_MODELS = {
  INKLING_SMALL: "thinkingmachines/inkling-2-small",
  NEMOTRON_ULTRA: "nvidia/nemotron-3-ultra-550b-a55b",
} as const;

export const OPENROUTER_MODELS = {
  GPT_OSS: "openai/gpt-oss-120b",
} as const;

export type NvidiaModelId = (typeof NVIDIA_MODELS)[keyof typeof NVIDIA_MODELS];
export type OpenRouterModelId = (typeof OPENROUTER_MODELS)[keyof typeof OPENROUTER_MODELS];
export type ModelId = NvidiaModelId | OpenRouterModelId;

/** Short names for people and agents. */
export const MODEL_LABELS: Readonly<Record<ModelId, string>> = {
  [NVIDIA_MODELS.INKLING_SMALL]: "Inkling 2 Small",
  [NVIDIA_MODELS.NEMOTRON_ULTRA]: "Nemotron Ultra 550B",
  [OPENROUTER_MODELS.GPT_OSS]: "GPT-OSS 120B",
};
