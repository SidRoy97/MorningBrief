// Wrapping fetch once here so every outbound call gets a timeout, retries, and backoff for free

type FetchOptions = {
  headers?: Record<string, string>;
  timeoutMs?: number;
  retries?: number;
};

const DEFAULT_TIMEOUT_MS = 10_000;
const DEFAULT_RETRIES = 3;

// Sleeping between retries with exponential backoff plus jitter so retries never stampede an API
function backoffDelay(attempt: number): number {
  const base = 500 * 2 ** attempt;
  return base + Math.random() * 250;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function fetchJson<T>(url: string, options: FetchOptions = {}): Promise<T> {
  const { headers = {}, timeoutMs = DEFAULT_TIMEOUT_MS, retries = DEFAULT_RETRIES } = options;

  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt++) {
    // Aborting hung requests so one slow provider can never stall the whole job
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const res = await fetch(url, { headers, signal: controller.signal });

      // Retrying on rate limits and server errors, failing immediately on other client errors
      if (res.status === 429 || res.status >= 500) {
        lastError = new Error(`HTTP ${res.status} from ${new URL(url).hostname}`);
        await sleep(backoffDelay(attempt));
        continue;
      }

      if (!res.ok) {
        throw new Error(`HTTP ${res.status} from ${new URL(url).hostname}`);
      }

      return (await res.json()) as T;
    } catch (err) {
      lastError = err;
      // Backing off before the next attempt when the failure looks transient
      if (attempt < retries) await sleep(backoffDelay(attempt));
    } finally {
      clearTimeout(timer);
    }
  }

  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}
