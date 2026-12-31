import { describe, expect, it } from "vitest";

import { NVIDIA_MODELS, OPENROUTER_MODELS } from "@uag/sdk/models";

import { buildKnownModelSet, validateModel } from "./modelValidation.js";

describe("validateModel", () => {
  const known = new Set([NVIDIA_MODELS.INKLING_SMALL, OPENROUTER_MODELS.GPT_OSS]);

  it("passes when no specific_model is requested", () => {
    expect(validateModel(undefined, known)).toEqual({ valid: true });
  });

  it("passes when the model is in the known set", () => {
    expect(validateModel(OPENROUTER_MODELS.GPT_OSS, known)).toEqual({ valid: true });
  });

  it("fails with a message listing valid models when the model is unknown", () => {
    const result = validateModel("made-up/model", known);
    expect(result.valid).toBe(false);
    expect(result.error).toContain("made-up/model");
    expect(result.error).toContain(NVIDIA_MODELS.INKLING_SMALL);
    expect(result.error).toContain(OPENROUTER_MODELS.GPT_OSS);
  });
});

describe("buildKnownModelSet", () => {
  it("unions listModels() across all providers", async () => {
    const providers = [
      { listModels: async () => ["a", "b"] },
      { listModels: async () => ["b", "c"] },
    ];
    const set = await buildKnownModelSet(providers);
    expect([...set].sort()).toEqual(["a", "b", "c"]);
  });

  it("also includes models exposed by the router", async () => {
    const providers = [{ listModels: async () => ["provider/model"] }];
    const router = { listRoutableModels: () => ["router/model", "provider/model"] };
    const set = await buildKnownModelSet(providers, router);
    expect([...set].sort()).toEqual(["provider/model", "router/model"]);
  });
});
