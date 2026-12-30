import { getGroqApiKey } from './env.ts';

export type GroqLane = 'fast' | 'indic';

// Ordered model fallback chains — leads with fastest active models on Groq (gpt-oss),
// automatically skipping deprecated, unavailable, or rate-limited models.
const LANE_MODELS: Record<GroqLane, string[]> = {
  fast: [
    'openai/gpt-oss-20b',
    'llama-3.1-8b-instant',
    'openai/gpt-oss-120b',
    'llama-3.3-70b-versatile',
  ],
  indic: [
    'openai/gpt-oss-120b',
    'openai/gpt-oss-20b',
    'qwen/qwen3-32b',
    'llama-3.3-70b-versatile',
  ],
};

export const PRIMARY_MODELS = {
  fast: LANE_MODELS.fast[0],
  indic: LANE_MODELS.indic[0],
  transcribe: 'whisper-large-v3-turbo',
  tts: 'canopylabs/orpheus-v1-english',
};

interface GroqChatResponse {
  model?: string;
  choices?: Array<{ message?: { content?: unknown } }>;
  error?: { message?: string; code?: string; type?: string };
}

function isAuthError(status: number, message: string): boolean {
  return (
    status === 401 ||
    status === 403 ||
    message.toLowerCase().includes('invalid_api_key') ||
    message.toLowerCase().includes('invalid api key')
  );
}

function shouldRetryNextModel(status: number, message: string): boolean {
  const m = message.toLowerCase();
  return (
    status === 400 ||
    status === 404 ||
    status === 429 ||
    status >= 500 ||
    m.includes('model_not_found') ||
    m.includes('decommissioned') ||
    m.includes('does not exist') ||
    m.includes('rate_limit') ||
    m.includes('over capacity') ||
    m.includes('json_validate_failed')
  );
}

function extractJsonObject(raw: string): Record<string, unknown> {
  const trimmed = raw.trim();
  const withoutFences = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    return JSON.parse(withoutFences) as Record<string, unknown>;
  } catch {
    const start = withoutFences.indexOf('{');
    const end = withoutFences.lastIndexOf('}');
    if (start >= 0 && end > start) {
      return JSON.parse(withoutFences.slice(start, end + 1)) as Record<string, unknown>;
    }
    throw new Error('Groq returned invalid JSON.');
  }
}

function buildModelExtras(model: string): Record<string, unknown> {
  // gpt-oss models emit internal reasoning tokens; setting reasoning_effort="low"
  // cuts latency dramatically AND prevents hidden thoughts from crowding out JSON output.
  if (model.startsWith('openai/gpt-oss-')) {
    return { reasoning_effort: 'low' };
  }
  return {};
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  label: string
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (controller.signal.aborted) {
      throw new Error(`${label} timed out after ${timeoutMs}ms.`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function callGroqJson<T = Record<string, unknown>>(params: {
  lane: GroqLane;
  system: string;
  prompt: string;
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
}): Promise<{ data: T; model: string; latencyMs: number }> {
  const apiKey = getGroqApiKey();
  if (!apiKey) {
    throw new Error('GROQ_API_KEY is not configured on the server.');
  }

  const startedAt = Date.now();
  const models = LANE_MODELS[params.lane];
  let lastError: Error | null = null;

  for (const model of models) {
    try {
      const response = await fetchWithTimeout(
        'https://api.groq.com/openai/v1/chat/completions',
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model,
            messages: [
              { role: 'system', content: params.system },
              { role: 'user', content: params.prompt },
            ],
            response_format: { type: 'json_object' },
            temperature: params.temperature ?? 0.25,
            max_tokens: params.maxTokens ?? 2400,
            ...buildModelExtras(model),
          }),
        },
        params.timeoutMs ?? 18000,
        `Groq (${model})`
      );

      const body = (await response.json().catch(() => ({}))) as GroqChatResponse;
      if (!response.ok) {
        const msg = body.error?.message || `Groq API returned status ${response.status}.`;
        if (isAuthError(response.status, msg)) {
          throw new Error(`401 ${msg}`);
        }
        if (shouldRetryNextModel(response.status, msg)) {
          lastError = new Error(msg);
          continue;
        }
        throw new Error(msg);
      }

      const content = body.choices?.[0]?.message?.content;
      if (typeof content !== 'string' || !content.trim()) {
        lastError = new Error('Groq returned an empty response.');
        continue;
      }

      const parsed = extractJsonObject(content) as T;
      return {
        data: parsed,
        model: body.model || model,
        latencyMs: Date.now() - startedAt,
      };
    } catch (err) {
      const error = err instanceof Error ? err : new Error(String(err));
      if (isAuthError(0, error.message)) {
        throw error;
      }
      lastError = error;
    }
  }

  throw lastError || new Error('All Groq models failed to respond.');
}

export async function callGroqText(params: {
  lane: GroqLane;
  system: string;
  prompt: string;
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
}): Promise<{ text: string; model: string; latencyMs: number }> {
  const apiKey = getGroqApiKey();
  if (!apiKey) {
    throw new Error('GROQ_API_KEY is not configured on the server.');
  }

  const startedAt = Date.now();
  const models = LANE_MODELS[params.lane];
  let lastError: Error | null = null;

  for (const model of models) {
    try {
      const response = await fetchWithTimeout(
        'https://api.groq.com/openai/v1/chat/completions',
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model,
            messages: [
              { role: 'system', content: params.system },
              { role: 'user', content: params.prompt },
            ],
            temperature: params.temperature ?? 0.35,
            max_tokens: params.maxTokens ?? 700,
            ...buildModelExtras(model),
          }),
        },
        params.timeoutMs ?? 12000,
        `Groq (${model})`
      );

      const body = (await response.json().catch(() => ({}))) as GroqChatResponse;
      if (!response.ok) {
        const msg = body.error?.message || `Groq API returned status ${response.status}.`;
        if (isAuthError(response.status, msg)) {
          throw new Error(`401 ${msg}`);
        }
        if (shouldRetryNextModel(response.status, msg)) {
          lastError = new Error(msg);
          continue;
        }
        throw new Error(msg);
      }

      const content = body.choices?.[0]?.message?.content;
      if (typeof content !== 'string' || !content.trim()) {
        lastError = new Error('Groq returned an empty response.');
        continue;
      }

      return {
        text: content.trim(),
        model: body.model || model,
        latencyMs: Date.now() - startedAt,
      };
    } catch (err) {
      const error = err instanceof Error ? err : new Error(String(err));
      if (isAuthError(0, error.message)) {
        throw error;
      }
      lastError = error;
    }
  }

  throw lastError || new Error('All Groq models failed to respond.');
}
