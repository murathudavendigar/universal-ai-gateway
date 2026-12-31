import type {
  AIProvider,
  ChatChunk,
  ChatRequest,
  ChatResponse,
} from "@uag/sdk/provider";

import {
  AllProvidersFailedError,
  type FailedAttempt,
  sanitizeError,
} from "./attempts.js";
import {
  DEFAULT_ATTEMPT_TIMEOUT_MS,
  withAttemptTimeout,
} from "./attemptTimeout.js";
import { ProviderRegistry } from "./registry.js";
import { Router } from "./router.js";
import type { RoutePlan, TaskType } from "./types.js";

export type GatewayChatRequest = Omit<ChatRequest, "model"> & {
  model?: string;
};

export interface GatewayChatOptions {
  /** Prefer skipping these providers when healthier alternatives remain. */
  skipProviderIds?: ReadonlySet<string>;
  /**
   * Optional quality gate for non-streaming chat. Return a rejection reason to
   * treat the response as a failure and fall through to the next plan; return
   * `null`/`undefined` to accept it.
   */
  validateResponse?: (response: ChatResponse) => string | null | undefined;
  /**
   * How long a model may take to answer before the next one is tried. The last
   * candidate is never cut off, because nothing is left to try.
   */
  attemptTimeoutMs?: number;
}

export interface GatewayChatResponse extends ChatResponse {
  /** Models that were tried and failed before this answer, in order. */
  failedAttempts: FailedAttempt[];
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function orderPlans(
  plans: RoutePlan[],
  skipProviderIds?: ReadonlySet<string>,
): RoutePlan[] {
  if (!skipProviderIds?.size) return plans;
  const preferred = plans.filter(
    (plan) => !skipProviderIds.has(plan.providerId),
  );
  const deferred = plans.filter((plan) => skipProviderIds.has(plan.providerId));
  // Keep unhealthy providers as last-resort fallbacks so we don't hard-fail
  // when every registered provider is temporarily marked unhealthy.
  return preferred.length > 0 ? [...preferred, ...deferred] : plans;
}

export class AIGateway {
  constructor(
    private readonly registry: ProviderRegistry,
    private readonly router: Router,
  ) {}

  /**
   * Router plans restricted to registered providers. A chain that references a
   * provider without an API key must not abort the fallback loop.
   */
  private plansFor(task: TaskType, options?: GatewayChatOptions): RoutePlan[] {
    const registered = this.router
      .route({ task })
      .filter((plan) => this.registry.has(plan.providerId));
    return orderPlans(registered, options?.skipProviderIds);
  }

  /** A model chosen by the caller goes to its own provider only, with no fallback. */
  private planForModel(model: string): RoutePlan {
    const plan = this.router.planForModel(model);
    if (!plan) throw new Error(`Model '${model}' is not in any routing chain.`);
    if (!this.registry.has(plan.providerId)) {
      throw new Error(
        `Model '${model}' needs the '${plan.providerId}' provider, which has no API key.`,
      );
    }
    return plan;
  }

  /** Runs `attempt` on each candidate in order until one succeeds. */
  private async firstSuccess<T>(
    request: GatewayChatRequest,
    task: TaskType,
    options: GatewayChatOptions | undefined,
    attempt: (provider: AIProvider, request: ChatRequest) => Promise<T>,
  ): Promise<{ value: T; failedAttempts: FailedAttempt[] }> {
    const plans = request.model
      ? [this.planForModel(request.model)]
      : this.plansFor(task, options);
    const timeoutMs = options?.attemptTimeoutMs ?? DEFAULT_ATTEMPT_TIMEOUT_MS;
    const failedAttempts: FailedAttempt[] = [];

    for (const [index, { providerId, model }] of plans.entries()) {
      const provider = this.registry.get(providerId);
      const isLast = index === plans.length - 1;
      const startedAt = Date.now();

      try {
        const value = await withAttemptTimeout(
          (signal) => attempt(provider, { ...request, model, signal }),
          isLast ? undefined : timeoutMs,
        );
        return { value, failedAttempts };
      } catch (error) {
        const message = sanitizeError(errorMessage(error));
        failedAttempts.push({
          provider: providerId,
          model,
          ms: Date.now() - startedAt,
          error: message,
        });
        console.warn(
          `[Gateway Fallback] Model ${model} (${providerId}) failed (${message})` +
            (isLast ? "." : ", trying next..."),
        );
      }
    }

    throw new AllProvidersFailedError(task, failedAttempts);
  }

  async chat(
    request: GatewayChatRequest,
    task: TaskType = "chat",
    options?: GatewayChatOptions,
  ): Promise<GatewayChatResponse> {
    const { value, failedAttempts } = await this.firstSuccess(
      request,
      task,
      options,
      async (provider, providerRequest) => {
        const response = await provider.chat(providerRequest);
        const rejection = options?.validateResponse?.(response);
        if (rejection) throw new Error(`Response rejected: ${rejection}`);
        return response;
      },
    );
    return { ...value, failedAttempts };
  }

  /** Falls back only until the first chunk arrives; after that the stream is committed. */
  async *streamChat(
    request: GatewayChatRequest,
    task: TaskType = "chat",
    options?: GatewayChatOptions,
  ): AsyncGenerator<ChatChunk, void, unknown> {
    const { value } = await this.firstSuccess(
      request,
      task,
      options,
      async (provider, providerRequest) => {
        const iterator = provider.streamChat(providerRequest);
        return { iterator, first: await iterator.next() };
      },
    );

    if (!value.first.done) yield value.first.value;
    yield* value.iterator;
  }
}
