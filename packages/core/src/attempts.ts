export interface FailedAttempt {
  provider: string;
  model: string;
  ms: number;
  error: string;
}

const MAX_ERROR_LENGTH = 140;

/** Turns a JSON problem body into "410 Gone: detail"; other text is unchanged. */
function readableError(message: string): string {
  try {
    const { status, title, detail } = JSON.parse(message);
    if (status && title && detail) return `${status} ${title}: ${detail}`;
  } catch {
    // Not JSON: use the message as it is.
  }
  return message;
}

/** Provider errors can quote keys, accounts and request IDs. Strip them. */
export function sanitizeError(message: string): string {
  return readableError(message)
    .replace(/Bearer\s+\S+/gi, "[removed]")
    .replace(/\b(?:sk-|nvapi-|user_|org_|req_|gen-)[\w-]+/gi, "[removed]")
    .replace(/\b[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\b/gi, "[removed]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_ERROR_LENGTH);
}

export class AllProvidersFailedError extends Error {
  constructor(
    task: string,
    readonly failedAttempts: FailedAttempt[]
  ) {
    const last = failedAttempts.at(-1)?.error ?? "no registered provider for this task";
    super(`All providers failed for task '${task}'. Last error: ${last}`);
    this.name = "AllProvidersFailedError";
  }
}
