import { sanitizeError, type TaskType } from "@uag/core";
import type { AIProvider, ChatRequest, ChatResponse } from "@uag/sdk/provider";

import { rejectLowQualityResponse } from "../packages/operator/src/responseQuality.js";

export type Attempt = {
  provider: string;
  model: string;
  ms: number;
  ok: boolean;
  error?: string;
};

export type RecordedRun = {
  id: string;
  task: TaskType;
  prompt: string;
  injectedFailure: boolean;
  attempts: Attempt[];
  response: string;
  responseTruncated: boolean;
  totalTokens: number | null;
};

/** `recordedAt` is YYYY-MM-DD. */
export type RunsFile = { recordedAt: string; runs: RecordedRun[] };

export const INJECTED_FAILURE = "failure injected";
function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("timed out")), timeoutMs);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/** Records every attempt the gateway makes, without changing what it does. */
export class RunRecorder {
  readonly attempts: Attempt[] = [];

  constructor(
    private readonly options: { timeoutMs: number; injectFirstFailure?: boolean }
  ) {}

  wrap(provider: AIProvider): AIProvider {
    return {
      name: provider.name,
      chat: (request) => this.record(provider, request),
      streamChat: (request) => provider.streamChat(request),
      listModels: () => provider.listModels(),
      health: () => provider.health(),
    };
  }

  /** The gateway's own quality gate; a rejection turns the attempt into a failure. */
  validateResponse = (response: ChatResponse): string | null => {
    const rejection = rejectLowQualityResponse(response);
    const last = this.attempts.at(-1);
    if (rejection && last) {
      last.ok = false;
      last.error = sanitizeError(rejection);
    }
    return rejection;
  };

  private async record(
    provider: AIProvider,
    request: ChatRequest
  ): Promise<ChatResponse> {
    const attempt = { provider: provider.name, model: request.model };

    if (this.options.injectFirstFailure && this.attempts.length === 0) {
      this.attempts.push({ ...attempt, ms: 0, ok: false, error: INJECTED_FAILURE });
      throw new Error(INJECTED_FAILURE);
    }

    const startedAt = performance.now();
    const elapsed = () => Math.round(performance.now() - startedAt);

    try {
      const response = await withTimeout(
        provider.chat(request),
        this.options.timeoutMs
      );
      this.attempts.push({ ...attempt, ms: elapsed(), ok: true });
      return response;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.attempts.push({
        ...attempt,
        ms: elapsed(),
        ok: false,
        error: sanitizeError(message),
      });
      throw error;
    }
  }
}
