import type { LanguageModel } from "ai";
import { MockLanguageModelV4 } from "ai/test";

/** Deterministic offline model: answers every turn with a fixed line. Enables demo/tests with no API key. */
export function createMockModel(reply = "Mock assistant: I can help you book, move or cancel an appointment."): LanguageModel {
  return new MockLanguageModelV4({
    doStream: async () => ({
      stream: new ReadableStream({
        start(c) {
          c.enqueue({ type: "stream-start", warnings: [] });
          c.enqueue({ type: "text-start", id: "t1" });
          c.enqueue({ type: "text-delta", id: "t1", delta: reply });
          c.enqueue({ type: "text-end", id: "t1" });
          c.enqueue({
            type: "finish",
            finishReason: { unified: "stop", raw: "stop" },
            usage: {
              inputTokens: { total: 0, noCache: 0, cacheRead: 0, cacheWrite: 0 },
              outputTokens: { total: 0, text: 0, reasoning: 0 },
            },
          });
          c.close();
        },
      }),
    }),
  } as never) as unknown as LanguageModel;
}
