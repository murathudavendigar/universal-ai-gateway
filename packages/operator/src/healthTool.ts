import type { AIProvider } from "@uag/sdk/provider";

export type HealthCheckProvider = Pick<AIProvider, "name" | "health" | "listModels">;

export interface HealthCheckDeps {
  providers: HealthCheckProvider[];
}

async function checkProvider(provider: HealthCheckProvider) {
  try {
    const { healthy, unavailableModels, error } = await provider.health();
    const models = healthy ? await provider.listModels() : [];
    return {
      id: provider.name,
      healthy,
      model_count: healthy ? models.length - unavailableModels.length : 0,
      unavailable_models: unavailableModels,
      ...(error ? { error } : {}),
    };
  } catch (error) {
    return {
      id: provider.name,
      healthy: false,
      model_count: 0,
      unavailable_models: [],
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

export function createHealthHandler(deps: HealthCheckDeps) {
  return async function health(): Promise<string> {
    const checks = await Promise.all(deps.providers.map(checkProvider));

    const healthyCount = checks.filter((check) => check.healthy).length;
    const unavailable = checks.flatMap((check) => check.unavailable_models);
    const allGood = healthyCount === checks.length && unavailable.length === 0;

    return JSON.stringify({
      status: allGood ? "ok" : "degraded",
      gateway: "Universal AI Gateway",
      providers: checks,
      message:
        `${healthyCount}/${checks.length} provider(s) healthy.` +
        (unavailable.length > 0 ? ` No longer offered: ${unavailable.join(", ")}.` : ""),
    });
  };
}
