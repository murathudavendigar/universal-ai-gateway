import { describe, expect, it } from "vitest";

import { createHealthHandler } from "./healthTool.js";

const provider = (name: string, health: () => Promise<{ healthy: boolean; unavailableModels: string[] }>) => ({
  name,
  health,
  listModels: async () => ["model-a", "model-b"],
});
const up = async () => ({ healthy: true, unavailableModels: [] });

describe("health", () => {
  it("reports ok when every provider and model is available", async () => {
    const health = createHealthHandler({ providers: [provider("nvidia", up)] });
    const result = JSON.parse(await health());

    expect(result.status).toBe("ok");
    expect(result.providers).toEqual([
      { id: "nvidia", healthy: true, model_count: 2, unavailable_models: [] },
    ]);
  });

  it("reports degraded and names a model the provider no longer offers", async () => {
    const health = createHealthHandler({
      providers: [
        provider("nvidia", async () => ({ healthy: true, unavailableModels: ["model-b"] })),
        provider("openrouter", up),
      ],
    });
    const result = JSON.parse(await health());

    expect(result.status).toBe("degraded");
    expect(result.providers[0]).toMatchObject({ healthy: true, model_count: 1 });
    expect(result.message).toContain("model-b");
  });

  it("reports degraded with the reason when a provider fails", async () => {
    const health = createHealthHandler({
      providers: [
        provider("nvidia", async () => {
          throw new Error("down");
        }),
        provider("openrouter", up),
      ],
    });
    const result = JSON.parse(await health());

    expect(result.status).toBe("degraded");
    expect(result.providers[0]).toMatchObject({ healthy: false, model_count: 0, error: "down" });
  });
});
