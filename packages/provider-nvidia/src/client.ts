import { MODELS } from "./models.js";
import { parseSSEStream } from "./sse.js";

const BASE_URL = "https://integrate.api.nvidia.com/v1";
const HEALTH_TIMEOUT_MS = 10_000;

export class NvidiaClient {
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
      throw new Error("NVIDIA stream response has no body.");
    }

    yield* parseSSEStream(response.body);
  }

  /**
   * NVIDIA's catalogue is public, so the key is checked with a chat request that
   * has no messages: a valid key gets 400 and no tokens are used.
   */
  async verifyKey(): Promise<void> {
    const response = await fetch(`${BASE_URL}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ model: MODELS.NEMOTRON_ULTRA, messages: [] }),
      signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS),
    });
    if (
      response.status === 401 ||
      response.status === 403 ||
      response.status >= 500
    ) {
      throw new Error(
        `NVIDIA refused the health check (HTTP ${response.status}).`,
      );
    }
  }

  async fetchCatalogue(): Promise<string[]> {
    const response = await fetch(`${BASE_URL}/models`, {
      signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS),
    });
    if (!response.ok) {
      throw new Error(`NVIDIA model list failed (HTTP ${response.status}).`);
    }
    const body = (await response.json()) as { data: Array<{ id: string }> };
    return body.data.map((model) => model.id);
  }
}
