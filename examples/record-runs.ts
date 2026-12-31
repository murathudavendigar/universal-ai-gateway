/**
 * Records real gateway runs to JSON for the portfolio case study.
 * Usage: pnpm exec tsx examples/record-runs.ts <output.json>
 */
import "dotenv/config";
import { writeFileSync } from "node:fs";
import { env } from "node:process";

import { AIGateway, ProviderRegistry, Router, type TaskType } from "@uag/core";
import { createNvidiaProvider } from "@uag/provider-nvidia";
import { createOpenRouterProvider } from "@uag/provider-openrouter";

import { type RecordedRun, RunRecorder, type RunsFile } from "./run-recorder.js";

const TIMEOUT_MS = 300_000;
const MAX_TOKENS = 1500;
const MAX_RESPONSE_LENGTH = 2400;

type Job = { id: string; task: TaskType; prompt: string };

const JOBS: Job[] = [
  {
    id: "coding",
    task: "coding",
    prompt:
      "Write a TypeScript function that groups an array of objects by a key. Keep the return type accurate. Code first, then two sentences on the types.",
  },
  {
    id: "reasoning",
    task: "reasoning",
    prompt:
      "A job queue retries failed jobs up to 3 times. Each attempt fails independently 20% of the time. What share of jobs still fail after the first attempt and all 3 retries? Show the steps briefly.",
  },
  {
    id: "documentation",
    task: "documentation",
    prompt:
      "Write a short README section that explains exponential backoff with jitter to a junior developer. Include one small example. Keep it under 150 words.",
  },
  {
    id: "review",
    task: "review",
    prompt:
      "Review this React code and list the real problems, most important first: `useEffect(() => { fetch('/api/user/' + id).then(r => r.json()).then(setUser) }, [])`. Keep it under 150 words.",
  },
  {
    id: "chat",
    task: "chat",
    prompt:
      "Explain the difference between a process and a thread in three sentences.",
  },
];

/** Only recorded when no run above fell back on its own. */
const FALLBACK_JOB: Job = {
  id: "fallback",
  task: "coding",
  prompt: "Write a TypeScript debounce function with a cancel method. Code only.",
};

async function record(job: Job, injectFirstFailure = false): Promise<RecordedRun> {
  const recorder = new RunRecorder({ timeoutMs: TIMEOUT_MS, injectFirstFailure });
  const registry = new ProviderRegistry();
  registry.register(recorder.wrap(createOpenRouterProvider(env.OPENROUTER_API_KEY!)));
  registry.register(recorder.wrap(createNvidiaProvider(env.NVIDIA_API_KEY!)));

  const response = await new AIGateway(registry, new Router()).chat(
    { messages: [{ role: "user", content: job.prompt }], maxTokens: MAX_TOKENS },
    job.task,
    { validateResponse: recorder.validateResponse }
  );

  const content = response.content.trim();
  console.log(job.id, recorder.attempts, response.finishReason);
  return {
    ...job,
    injectedFailure: injectFirstFailure,
    attempts: recorder.attempts,
    response: content.slice(0, MAX_RESPONSE_LENGTH),
    responseTruncated:
      content.length > MAX_RESPONSE_LENGTH || response.finishReason === "length",
    totalTokens: response.usage?.totalTokens ?? null,
  };
}

async function main() {
  const output = process.argv[2];
  if (!output) throw new Error("Usage: tsx examples/record-runs.ts <output.json>");

  const runs: RecordedRun[] = [];
  for (const job of JOBS) runs.push(await record(job));
  if (runs.every((run) => run.attempts.length === 1)) {
    runs.push(await record(FALLBACK_JOB, true));
  }

  const file: RunsFile = {
    recordedAt: new Date().toISOString().slice(0, 10),
    runs,
  };
  writeFileSync(output, `${JSON.stringify(file, null, 2)}\n`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
