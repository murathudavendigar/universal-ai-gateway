import { parseSSEStream } from "./sse.js";

const BASE_URL = "https://openrouter.ai/api/v1";
const HEALTH_TIMEOUT_MS = 10_000;

export class OpenRouterClient {
  constructor(private readonly apiKey: string) {}

  async chat(body: unknown, signal?: AbortSignal) {
    const response = await fetch(`${BASE_URL}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal,
    });

    if (!response.ok) {
      throw new Error(await response.text());
    }

    return response.json();
  }

  async *chatStream(
    body: Record<string, unknown>,
    signal?: AbortSignal,
  ): AsyncGenerator<string, void, unknown> {
    const response = await fetch(`${BASE_URL}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
        Accept: "text/event-stream",
      },
      body: JSON.stringify({ ...body, stream: true }),
      signal,
    });

    if (!response.ok) {
      throw new Error(await response.text());
    }

    if (!response.body) {
      throw new Error("OpenRouter stream response has no body.");
    }

    yield* parseSSEStream(response.body);
  }

  /** OpenRouter's catalogue is public, so the key is checked on its own endpoint. */
  async verifyKey(): Promise<void> {
    const response = await fetch(`${BASE_URL}/key`, {
      headers: { Authorization: `Bearer ${this.apiKey}` },
      signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS),
    });
    if (!response.ok) {
      throw new Error(
        `OpenRouter refused the health check (HTTP ${response.status}).`,
      );
    }
  }

  async fetchCatalogue(): Promise<string[]> {
    const response = await fetch(`${BASE_URL}/models`, {
      signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS),
    });
    if (!response.ok) {
      throw new Error(
        `OpenRouter model list failed (HTTP ${response.status}).`,
      );
    }
    const body = (await response.json()) as { data: Array<{ id: string }> };
    return body.data.map((model) => model.id);
  }
}
