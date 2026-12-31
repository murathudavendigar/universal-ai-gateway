import { NVIDIA_MODELS, OPENROUTER_MODELS } from "@uag/sdk/models";

import type { RoutePlan, RouteRequest, TaskType } from "./types.js";

const ALL_TASK_TYPES: TaskType[] = [
  "chat",
  "documentation",
  "coding",
  "review",
  "reasoning",
];

const GPT_OSS: RoutePlan = { providerId: "openrouter", model: OPENROUTER_MODELS.GPT_OSS };
const INKLING_SMALL: RoutePlan = { providerId: "nvidia", model: NVIDIA_MODELS.INKLING_SMALL };
const NEMOTRON_ULTRA: RoutePlan = { providerId: "nvidia", model: NVIDIA_MODELS.NEMOTRON_ULTRA };

export class Router {
  listRoutableModels(): string[] {
    const models = new Set<string>();

    for (const task of ALL_TASK_TYPES) {
      for (const plan of this.route({ task })) {
        models.add(plan.model);
      }
    }

    return [...models].sort();
  }

  /** The provider that serves a routable model, whatever the task. */
  planForModel(model: string): RoutePlan | undefined {
    return ALL_TASK_TYPES.flatMap((task) => this.route({ task })).find(
      (plan) => plan.model === model
    );
  }

  route(request: RouteRequest): RoutePlan[] {
    switch (request.task) {
      case "documentation":
        return [GPT_OSS, INKLING_SMALL];

      case "reasoning":
        return [NEMOTRON_ULTRA, INKLING_SMALL, GPT_OSS];

      case "coding":
        return [GPT_OSS, NEMOTRON_ULTRA, INKLING_SMALL];

      case "review":
      case "chat":
      default:
        return [INKLING_SMALL, GPT_OSS, NEMOTRON_ULTRA];
    }
  }
}
