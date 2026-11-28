// Gemini provider — server-side only. The API key never leaves this process and is never logged.
// Every caller must handle a `null` result by falling back to the rule-based layer (Layer 1).

const API_BASE = 'https://generativelanguage.googleapis.com/v1beta';
const DEFAULT_TIMEOUT_MS = 10000;
const MAX_RETRIES = 2; // retries on 429 / 5xx with exponential backoff

export interface GeminiCallMeta {
  ok: boolean;
  model: string;
  latencyMs: number;
  status?: number;
  error?: string; // sanitized, never contains the key
}

let lastCall: GeminiCallMeta | null = null;
export const getLastGeminiCall = () => lastCall;

function apiKey(): string | null {
  const k = process.env.GEMINI_API_KEY?.trim();
  return k && k !== 'your-key-here' ? k : null;
}

export function geminiModel(): string {
  return process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash-lite';
}

export const isGeminiConfigured = () => apiKey() !== null;

/** Remove anything that looks like the API key from a message before logging/returning it. */
function sanitize(msg: string): string {
  const k = apiKey();
  let out = k ? msg.split(k).join('***') : msg;
  out = out.replace(/key=[^&\s"]+/g, 'key=***');
  return out.slice(0, 300);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Call Gemini with a system prompt, user content and a JSON response schema.
 * Returns the parsed JSON object, or null on any failure (timeout, quota, bad JSON, no key).
 */
export async function callGemini<T = unknown>(
  systemPrompt: string,
  userContent: string,
  responseSchema: object,
  opts: { timeoutMs?: number; temperature?: number } = {},
): Promise<T | null> {
  const key = apiKey();
  const model = geminiModel();
  const started = Date.now();
  if (!key) {
    lastCall = { ok: false, model, latencyMs: 0, error: 'GEMINI_API_KEY not set' };
    return null;
  }

  const body = {
    systemInstruction: { parts: [{ text: systemPrompt }] },
    contents: [{ role: 'user', parts: [{ text: userContent }] }],
    generationConfig: {
      responseMimeType: 'application/json',
      responseSchema,
      temperature: opts.temperature ?? 0.3,
      // Lower thinking = lower latency. Set GEMINI_THINKING_LEVEL=off for models that reject thinkingConfig.
      ...(process.env.GEMINI_THINKING_LEVEL !== 'off' ? { thinkingConfig: { thinkingLevel: process.env.GEMINI_THINKING_LEVEL || 'low' } } : {}),
    },
  };

  // Hard overall deadline: retries/backoff never push one call past its timeout budget.
  const hardStop = started + (opts.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    const remaining = hardStop - Date.now();
    if (remaining < 500) return fail(model, started, undefined, 'Timeout');
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), remaining);
    try {
      const res = await fetch(`${API_BASE}/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify(body),
        signal: ctrl.signal,
      });

      if (res.status === 429 || res.status >= 500) {
        const text = sanitize(await res.text());
        clearTimeout(timer);
        if (attempt < MAX_RETRIES && Date.now() + 500 * 2 ** attempt < hardStop - 2000) {
          await sleep(500 * 2 ** attempt);
          continue;
        }
        return fail(model, started, res.status, `HTTP ${res.status}: ${text}`);
      }
      if (!res.ok) {
        clearTimeout(timer);
        return fail(model, started, res.status, `HTTP ${res.status}: ${sanitize(await res.text())}`);
      }

      const data: any = await res.json(); // body read is still covered by the abort timer
      clearTimeout(timer);
      const text: string | undefined = data?.candidates?.[0]?.content?.parts
        ?.map((p: any) => p.text ?? '')
        .join('');
      if (!text) return fail(model, started, res.status, 'Empty response from model');
      try {
        const parsed = JSON.parse(text) as T;
        lastCall = { ok: true, model, latencyMs: Date.now() - started, status: res.status };
        return parsed;
      } catch {
        return fail(model, started, res.status, 'Model returned invalid JSON');
      }
    } catch (e: any) {
      clearTimeout(timer);
      const msg = e?.name === 'AbortError' ? 'Timeout' : sanitize(String(e?.message ?? e));
      if (attempt < MAX_RETRIES && msg !== 'Timeout' && Date.now() + 500 * 2 ** attempt < hardStop - 2000) {
        await sleep(500 * 2 ** attempt);
        continue;
      }
      return fail(model, started, undefined, msg);
    }
  }
  return fail(model, started, undefined, 'Unknown failure');
}

function fail(model: string, started: number, status: number | undefined, error: string): null {
  lastCall = { ok: false, model, latencyMs: Date.now() - started, status, error };
  console.warn(`[gemini] call failed (${model}, ${status ?? '-'}): ${error}`);
  return null;
}

/** List models that support generateContent. Used to suggest a Flash model, never assumed. */
export async function listGeminiModels(): Promise<string[] | null> {
  const key = apiKey();
  if (!key) return null;
  try {
    const res = await fetch(`${API_BASE}/models?pageSize=200`, {
      headers: { 'x-goog-api-key': key },
      signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS),
    });
    if (!res.ok) {
      console.warn(`[gemini] list models failed: HTTP ${res.status}`);
      return null;
    }
    const data: any = await res.json();
    return (data.models ?? [])
      .filter((m: any) => m.supportedGenerationMethods?.includes('generateContent'))
      .map((m: any) => String(m.name).replace(/^models\//, ''));
  } catch (e: any) {
    console.warn(`[gemini] list models failed: ${sanitize(String(e?.message ?? e))}`);
    return null;
  }
}

/** Pick a suggested Flash model from the discovered list (prefers stable, newest). */
export function suggestFlashModel(models: string[]): string | null {
  // Prefer plain versioned Flash models like "gemini-3.8-flash", highest version first.
  const versioned = models
    .map((m) => ({ m, v: m.match(/^gemini-(\d+(?:\.\d+)?)-flash$/)?.[1] }))
    .filter((x): x is { m: string; v: string } => !!x.v)
    .sort((a, b) => parseFloat(b.v) - parseFloat(a.v));
  if (versioned.length) return versioned[0].m;
  if (models.includes('gemini-flash-latest')) return 'gemini-flash-latest';
  return models.find((m) => /flash/.test(m) && !/(lite|image|tts|audio|live)/.test(m)) ?? null;
}

/** Tiny end-to-end probe used by /api/health/ai and `npm run ai:test`. */
export async function pingGemini() {
  const schema = {
    type: 'OBJECT',
    properties: { ok: { type: 'BOOLEAN' }, replyAr: { type: 'STRING' } },
    required: ['ok', 'replyAr'],
  };
  const out = await callGemini<{ ok: boolean; replyAr: string }>(
    'You are a health check. Reply with JSON only.',
    'Return ok=true and replyAr = a 3-word Arabic greeting for a student.',
    schema,
  );
  return { result: out, meta: getLastGeminiCall() };
}
