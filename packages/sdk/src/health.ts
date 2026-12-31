export interface ProviderHealth {
  /** Reachable, key accepted, and at least one of its models still offered. */
  healthy: boolean;
  /** Models this gateway uses that the provider no longer offers. */
  unavailableModels: string[];
  error?: string;
}

export interface HealthProbe {
  /** Must reject when the provider refuses the API key. */
  verifyKey(): Promise<void>;
  /** Model IDs the provider offers right now. */
  fetchCatalogue(): Promise<string[]>;
}

/** Checks the key and the live catalogue without generating any tokens. */
export async function checkProviderHealth(
  probe: HealthProbe,
  models: readonly string[]
): Promise<ProviderHealth> {
  try {
    const [catalogue] = await Promise.all([probe.fetchCatalogue(), probe.verifyKey()]);
    const offered = new Set(catalogue);
    const unavailableModels = models.filter((model) => !offered.has(model));
    return { healthy: unavailableModels.length < models.length, unavailableModels };
  } catch (error) {
    return {
      healthy: false,
      unavailableModels: [],
      error: error instanceof Error ? error.message : String(error),
    };
  }
}
