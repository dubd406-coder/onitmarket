/**
 * AI provider (lib/ai.ts) — SERVER ONLY.
 *
 * A thin OpenAI wrapper used by the AI features: AI appraisals
 * (POST /api/appraisals/ai-estimate) and listing descriptions
 * (POST /api/listings/ai-description). Email replies will use it
 * later too.
 *
 * The key lives in OPENAI_API_KEY (env only, never committed, never
 * put in client code — this module is imported only by server
 * routes). When no key is set, aiAvailable() is false and callers
 * fall back to the free guide (see lib/appraisal.ts) instead of
 * erroring.
 *
 * Model: gpt-6-luna by default — cheap (fractions of a cent per
 * call). Set OPENAI_MODEL to override. Detailed appraisals are
 * free to visitors, so the cost is covered by the sale, not a fee.
 */

const OPENAI_URL = "https://api.openai.com/v1/chat/completions";
// gpt-4o-mini shuts down Jan 14, 2027 (OpenAI deprecations page,
// checked Dec 25, 2026); gpt-6-luna is OpenAI's recommended
// replacement and is cheaper per token.
const DEFAULT_MODEL = "gpt-6-luna";
const TIMEOUT_MS = 30_000;

/** Thrown when no API key is configured (callers treat as "unavailable"). */
export class AiUnavailableError extends Error {
  constructor() {
    super("AI is not configured: set OPENAI_API_KEY.");
    this.name = "AiUnavailableError";
  }
}

/** True when an OpenAI API key is configured. */
export function aiAvailable(): boolean {
  return Boolean(process.env.OPENAI_API_KEY?.trim());
}

function getModel(): string {
  return process.env.OPENAI_MODEL?.trim() || DEFAULT_MODEL;
}

export interface ChatCompletionInput {
  system: string;
  user: string;
  /** Ask for a JSON object response (response_format json_object). */
  json?: boolean;
  /** Optional image URL for the model to look at (vision). */
  imageUrl?: string;
  /** Hard cap on output tokens (cost circuit-breaker). */
  maxTokens?: number;
}

/**
 * One chat completion. Returns the model's text reply.
 * Throws AiUnavailableError when no key is set; throws an Error
 * with the HTTP status (never the key) on a non-OK response or a
 * timeout. The key is never logged.
 */
export async function chatCompletion({
  system,
  user,
  json,
  imageUrl,
  maxTokens = 1000,
}: ChatCompletionInput): Promise<string> {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) throw new AiUnavailableError();

  const userContent: unknown = imageUrl
    ? [
        { type: "text", text: user },
        { type: "image_url", image_url: { url: imageUrl } },
      ]
    : user;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(OPENAI_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: getModel(),
        messages: [
          { role: "system", content: system },
          { role: "user", content: userContent },
        ],
        max_completion_tokens: maxTokens,
        ...(json ? { response_format: { type: "json_object" } } : {}),
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`OpenAI request failed (HTTP ${res.status}).`);
    }
    const data = await res.json();
    const text = data?.choices?.[0]?.message?.content;
    if (typeof text !== "string" || !text.trim()) {
      throw new Error("OpenAI returned an empty reply.");
    }
    return text.trim();
  } catch (err) {
    if (err instanceof AiUnavailableError) throw err;
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error("OpenAI request timed out.");
    }
    throw err instanceof Error ? err : new Error("OpenAI request failed.");
  } finally {
    clearTimeout(timeout);
  }
}
