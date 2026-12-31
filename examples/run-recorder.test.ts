import {
  AIGateway,
  ProviderRegistry,
  Router,
  sanitizeError,
  type TaskType,
} from "@uag/core";
import type { AIProvider, ChatRequest, ChatResponse } from "@uag/sdk/provider";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { RunRecorder } from "./run-recorder.js";

type Reply = (request: ChatRequest) => Promise<ChatResponse>;

const answer = (name: string, content = "hello"): Reply =>
  async ({ model }) => ({ provider: name, model, content });

function fakeProvider(name: string, reply: Reply) {
  const chat = vi.fn(reply);
  const provider = {
    name,
    chat,
    streamChat: async function* () {},
    listModels: async () => [],
    health: async () => ({ healthy: true, unavailableModels: [] }),
  } satisfies AIProvider;
  return { provider, chat };
}

function run(
  recorder: RunRecorder,
  providers: AIProvider[],
  task: TaskType = "documentation"
) {
  const registry = new ProviderRegistry();
  for (const provider of providers) registry.register(recorder.wrap(provider));
  return new AIGateway(registry, new Router()).chat(
    { messages: [{ role: "user", content: "hi" }] },
    task,
    { validateResponse: recorder.validateResponse }
  );
}

describe("RunRecorder", () => {
  beforeEach(() => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  it("records a failed attempt, then the model that answered", async () => {
    const recorder = new RunRecorder({ timeoutMs: 1000 });
    await run(recorder, [
      fakeProvider("openrouter", async () => {
        throw new Error("503 upstream");
      }).provider,
      fakeProvider("nvidia", answer("nvidia")).provider,
    ]);
    expect(recorder.attempts.map((a) => a.ok)).toEqual([false, true]);
    expect(recorder.attempts[0]?.error).toBe("503 upstream");
  });

  it("marks an empty response as failed", async () => {
    const recorder = new RunRecorder({ timeoutMs: 1000 });
    await run(recorder, [
      fakeProvider("openrouter", answer("openrouter", "")).provider,
      fakeProvider("nvidia", answer("nvidia")).provider,
    ]);
    expect(recorder.attempts[0]).toMatchObject({
      ok: false,
      error: "empty response",
    });
    expect(recorder.attempts[1]?.ok).toBe(true);
  });

  it("times out a provider that never answers", async () => {
    const recorder = new RunRecorder({ timeoutMs: 20 });
    await run(recorder, [
      fakeProvider("openrouter", () => new Promise(() => {})).provider,
      fakeProvider("nvidia", answer("nvidia")).provider,
    ]);
    expect(recorder.attempts[0]?.error).toBe("timed out");
    expect(recorder.attempts[1]?.ok).toBe(true);
  });

  it("injects a failure into the first attempt only", async () => {
    const recorder = new RunRecorder({
      timeoutMs: 1000,
      injectFirstFailure: true,
    });
    const nvidia = fakeProvider("nvidia", answer("nvidia"));
    await run(recorder, [nvidia.provider], "reasoning");
    expect(recorder.attempts.map((a) => a.provider)).toEqual([
      "nvidia",
      "nvidia",
    ]);
    expect(recorder.attempts[0]?.error).toBe("failure injected");
    expect(nvidia.chat).toHaveBeenCalledTimes(1);
    expect(nvidia.chat.mock.calls[0]?.[0].model).toBe(
      recorder.attempts[1]?.model
    );
  });
});

describe("sanitizeError", () => {
  it("makes a JSON problem body readable", () => {
    const body = { type: "about:blank", title: "Gone", status: 410, detail: "Retired." };
    expect(sanitizeError(JSON.stringify(body))).toBe("410 Gone: Retired.");
  });

  it("removes keys and IDs, and keeps the message short", () => {
    const secrets = [
      "sk-or-v1-abc123",
      "nvapi-abc123",
      "Bearer abc123",
      "123e4567-e89b-12d3-a456-426614174000",
    ];
    const result = sanitizeError(`${secrets.join(" ")} ${"x".repeat(300)}`);
    for (const secret of secrets) expect(result).not.toContain(secret);
    expect(result).not.toContain("abc123");
    expect(result.length).toBeLessThanOrEqual(140);
  });
});
