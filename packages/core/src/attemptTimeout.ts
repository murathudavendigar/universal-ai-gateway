/**
 * How long one model may take before the gateway tries the next one. `chat`
 * needs the whole answer in this time, `streamChat` only the first chunk.
 * Healthy models took up to 86s for a 5,000-8,000 token answer (2026-12).
 */
export const DEFAULT_ATTEMPT_TIMEOUT_MS = 120_000;

/**
 * Runs one attempt and aborts it after `timeoutMs`. Without a `timeoutMs` the
 * attempt runs until the provider answers or fails.
 */
export async function withAttemptTimeout<T>(
  run: (signal?: AbortSignal) => Promise<T>,
  timeoutMs?: number
): Promise<T> {
  if (timeoutMs === undefined) return run();

  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      const error = new Error(`No answer within ${timeoutMs / 1000}s`);
      reject(error);
      controller.abort(error);
    }, timeoutMs);
  });

  try {
    return await Promise.race([run(controller.signal), deadline]);
  } finally {
    clearTimeout(timer);
  }
}
