import { createOpenAI } from "@ai-sdk/openai";
import type { LanguageModel } from "ai";
import { createMockModel } from "./mock";

export const NOT_CONFIGURED_MESSAGE = "The AI service is not configured. Please contact reception to manage your appointment.";
export const UNAVAILABLE_MESSAGE = "The assistant is temporarily unavailable — please try again or call reception.";

function realKey(v: string | undefined): string | undefined {
  const k = v?.trim();
  if (!k || /^sk-your|your-key|changeme|xxx/i.test(k)) return undefined;
  return k;
}

/** Wraps two models: if the primary throws (auth, 429, network), transparently use the fallback. */
function withFallback(primary: LanguageModel, fallback: LanguageModel): LanguageModel {
  /* eslint-disable @typescript-eslint/no-explicit-any */
  const p = primary as any;
  const f = fallback as any;
  /* eslint-enable @typescript-eslint/no-explicit-any */
  return {
    specificationVersion: p.specificationVersion,
    provider: `${p.provider}+fallback`,
    modelId: p.modelId,
    get supportedUrls() {
      return p.supportedUrls;
    },
    async doGenerate(opts: unknown) {
      try {
        return await p.doGenerate(opts);
      } catch (e) {
        console.error("[ai] primary model failed, using fallback:", (e as Error)?.message);
        return f.doGenerate(opts);
      }
    },
    async doStream(opts: unknown) {
      try {
        return await p.doStream(opts);
      } catch (e) {
        console.error("[ai] primary model failed, using fallback:", (e as Error)?.message);
        return f.doStream(opts);
      }
    },
  } as unknown as LanguageModel;
}

/** Returns a model, or null when nothing is configured. AI_PROVIDER=mock gives the deterministic offline model. */
export function getModel(): LanguageModel | null {
  const provider = (process.env.AI_PROVIDER || "openai").toLowerCase();
  if (provider === "mock") return createMockModel();

  const openaiKey = realKey(process.env.OPENAI_API_KEY);
  const orKey = realKey(process.env.OPENROUTER_API_KEY);
  const primary = openaiKey
    ? // Responses API: newer OpenAI models reject function tools on Chat Completions.
      createOpenAI({ apiKey: openaiKey }).responses(process.env.OPENAI_MODEL || "gpt-4.1-mini")
    : null;
  const fallback = orKey
    ? createOpenAI({ apiKey: orKey, baseURL: "https://openrouter.ai/api/v1" }).chat(
        process.env.OPENROUTER_MODEL || "openai/gpt-4.1-mini",
      )
    : null;
  if (primary && fallback) return withFallback(primary, fallback);
  return primary ?? fallback;
}
