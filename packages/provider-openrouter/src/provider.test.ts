import { describe, expect, it, vi } from "vitest";

import type { OpenRouterClient } from "./client.js";
import { MODELS } from "./models.js";
import { OpenRouterProvider } from "./provider.js";

function makeClient(chatImpl: (body: unknown) => Promise<unknown>) {
  return { chat: vi.fn(chatImpl), chatStream: vi.fn() } as unknown as OpenRouterClient;
}

describe("OpenRouterProvider.chat", () => {
  it("propagates finish_reason as finishReason", async () => {
    const client = makeClient(async () => ({
      model: MODELS.GPT_OSS,
      choices: [{ message: { content: "hi" }, finish_reason: "length" }],
      usage: { prompt_tokens: 1, completion_tokens: 2, total_tokens: 3 },
    }));

    const provider = new OpenRouterProvider(client);
    const response = await provider.chat({
      model: MODELS.GPT_OSS,
      messages: [{ role: "user", content: "hi" }],
    });

    expect(response.finishReason).toBe("length");
  });

  it("leaves finishReason undefined when the provider omits it", async () => {
    const client = makeClient(async () => ({
      model: "m",
      choices: [{ message: { content: "hi" } }],
    }));

    const provider = new OpenRouterProvider(client);
    const response = await provider.chat({
      model: "m",
      messages: [{ role: "user", content: "hi" }],
    });

    expect(response.finishReason).toBeUndefined();
  });
});
