import { describe, expect, it } from "vitest";

import { Router } from "@uag/core";
import { MODEL_LABELS, OPENROUTER_MODELS } from "@uag/sdk/models";

import {
  createListRoutingHandler,
  DELEGATE_TASK_TOOL_DESCRIPTION,
  ROUTABLE_TASK_TYPES,
  ROUTING_GUIDANCE,
} from "./routingGuide.js";

describe("createListRoutingHandler", () => {
  it("returns chains, models, and agent guidance", async () => {
    const router = new Router();
    const listRouting = createListRoutingHandler({
      router,
      knownModels: new Set([OPENROUTER_MODELS.GPT_OSS, "extra/model"]),
    });

    const payload = JSON.parse(await listRouting());

    expect(payload.status).toBe("success");
    expect(payload.guidance.specific_model_policy).toContain("Omit specific_model");
    expect(payload.chains.find((c: { task: string }) => c.task === "coding")?.plans[0]?.model).toBe(
      OPENROUTER_MODELS.GPT_OSS
    );
    expect(
      payload.chains.find((c: { task: string }) => c.task === "coding")?.mcp_delegate_supported
    ).toBe(true);
    expect(
      payload.chains.find((c: { task: string }) => c.task === "documentation")
        ?.mcp_delegate_supported
    ).toBe(false);
    expect(payload.models).toContain(OPENROUTER_MODELS.GPT_OSS);
    expect(payload.models).toContain("extra/model");
  });
});

describe("routing guidance", () => {
  const router = new Router();

  it.each(ROUTABLE_TASK_TYPES)("lists the router's own chain for %s", (task) => {
    expect(ROUTING_GUIDANCE.default_chains[task]).toEqual(
      router.route({ task }).map((plan) => `${plan.providerId}:${plan.model}`)
    );
  });

  it("names every routable model in the policy and the tool description", () => {
    const labels: Record<string, string> = MODEL_LABELS;
    for (const model of router.listRoutableModels()) {
      expect(ROUTING_GUIDANCE.specific_model_policy).toContain(model);
      expect(labels[model]).toBeDefined();
      expect(DELEGATE_TASK_TOOL_DESCRIPTION).toContain(labels[model]);
    }
  });
});
