import type { ChatRequest } from "@uag/sdk/provider";
import { describe, expect, it, vi } from "vitest";

import { AIGateway } from "./gateway.js";
import { ProviderRegistry } from "./registry.js";
import { Router } from "./router.js";

const MESSAGES = [{ role: "user" as const, content: "hi" }];
const router = new Router();
const [first, second] = router.route({ task: "coding" }) as [
  { providerId: string; model: string },
  { providerId: string; model: string },
];

type Chat = (request: ChatRequest) => Promise<string>;

function setup(chats: Record<string, Chat>) {
  const registry = new ProviderRegistry();
  const mocks = Object.entries(chats).map(([name, chat]) => {
    const mock = vi.fn(async (request: ChatRequest) => ({
      provider: name,
      model: request.model,
      content: await chat(request),
    }));
    registry.register({
      name,
      chat: mock,
      async *streamChat(request) {
        yield { provider: name, model: request.model, content: await chat(request) };
      },
      listModels: async () => [],
      health: async () => ({ healthy: true, unavailableModels: [] }),
    });
    return [name, mock] as const;
  });
  return { gateway: new AIGateway(registry, router), mocks: Object.fromEntries(mocks) };
}

const never: Chat = () => new Promise(() => {});
const answer: Chat = async () => "ok";
const gone: Chat = async () => {
  throw new Error('{"status":410,"title":"Gone","detail":"end of life"}');
};

describe("a model chosen by the caller", () => {
  it("goes only to the provider that serves it, even when that is later in the chain", async () => {
    const { gateway, mocks } = setup({ openrouter: answer, nvidia: answer });
    const response = await gateway.chat({ messages: MESSAGES, model: second.model }, "coding");

    expect(response.provider).toBe(second.providerId);
    expect(mocks[first.providerId]).not.toHaveBeenCalled();
  });

  it("does not fall back to another provider when it fails", async () => {
    const { gateway, mocks } = setup({ openrouter: answer, nvidia: gone });
    await expect(
      gateway.chat({ messages: MESSAGES, model: second.model }, "coding")
    ).rejects.toThrow(/410 Gone/);
    expect(mocks.openrouter).not.toHaveBeenCalled();
  });

  it("explains a missing provider key and an unknown model", async () => {
    const { gateway } = setup({ openrouter: answer });
    await expect(gateway.chat({ messages: MESSAGES, model: second.model })).rejects.toThrow(
      /no API key/
    );
    await expect(gateway.chat({ messages: MESSAGES, model: "made-up" })).rejects.toThrow(
      /not in any routing chain/
    );
  });
});

describe("failed attempts", () => {
  it("are returned with the answer that followed them", async () => {
    const { gateway } = setup({ openrouter: gone, nvidia: answer });
    const response = await gateway.chat({ messages: MESSAGES }, "coding");

    expect(response.failedAttempts).toEqual([
      expect.objectContaining({
        provider: first.providerId,
        model: first.model,
        error: "410 Gone: end of life",
      }),
    ]);
  });

  it("are attached to the error when every model fails", async () => {
    const { gateway } = setup({ openrouter: gone, nvidia: gone });
    await expect(gateway.chat({ messages: MESSAGES }, "coding")).rejects.toMatchObject({
      name: "AllProvidersFailedError",
      failedAttempts: { length: router.route({ task: "coding" }).length },
    });
  });
});

describe("a model that hangs", () => {
  it("is aborted and the next model answers", async () => {
    let signal: AbortSignal | undefined;
    const { gateway } = setup({
      openrouter: (request) => ((signal = request.signal), never(request)),
      nvidia: answer,
    });
    const response = await gateway.chat({ messages: MESSAGES }, "coding", { attemptTimeoutMs: 20 });

    expect(response.provider).toBe("nvidia");
    expect(response.failedAttempts[0]?.error).toBe("No answer within 0.02s");
    expect(signal?.aborted).toBe(true);
  });

  it("also falls back when streaming", async () => {
    const { gateway } = setup({ openrouter: never, nvidia: answer });
    const chunks = [];
    for await (const chunk of gateway.streamChat({ messages: MESSAGES }, "coding", {
      attemptTimeoutMs: 20,
    })) {
      chunks.push(chunk.provider);
    }
    expect(chunks).toEqual(["nvidia"]);
  });

  it("does not cut off the last candidate", async () => {
    const slow: Chat = () => new Promise((resolve) => setTimeout(() => resolve("late"), 60));
    const { gateway } = setup({ openrouter: slow });
    const response = await gateway.chat({ messages: MESSAGES }, "coding", { attemptTimeoutMs: 10 });
    expect(response.content).toBe("late");
  });
});
