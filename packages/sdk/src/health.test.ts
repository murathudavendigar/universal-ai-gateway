import { describe, expect, it } from "vitest";

import { checkProviderHealth } from "./health.js";

const probe = (catalogue: string[], verifyKey = async () => {}) => ({
  verifyKey,
  fetchCatalogue: async () => catalogue,
});

describe("checkProviderHealth", () => {
  it("stays healthy but names a retired model", async () => {
    expect(await checkProviderHealth(probe(["a", "x"]), ["a", "b"])).toEqual({
      healthy: true,
      unavailableModels: ["b"],
    });
  });

  it("is unhealthy when none of its models are offered", async () => {
    expect((await checkProviderHealth(probe(["x"]), ["a"])).healthy).toBe(false);
  });

  it("is unhealthy when the key is refused, even if the catalogue is public", async () => {
    const refused = probe(["a"], async () => {
      throw new Error("HTTP 403");
    });
    expect(await checkProviderHealth(refused, ["a"])).toEqual({
      healthy: false,
      unavailableModels: [],
      error: "HTTP 403",
    });
  });
});
