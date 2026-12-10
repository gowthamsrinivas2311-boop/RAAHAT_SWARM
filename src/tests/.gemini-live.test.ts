import { describe, expect, it } from "vitest";
import { generateText } from "@/lib/llm";

describe("live Gemini smoke test", () => {
  it("returns a Gemini response or deterministic fallback", async () => {
    const result = await generateText({
      systemPrompt: "You are a test probe. Answer with one short sentence.",
      userPrompt: "Say Gemini is connected.",
      deterministicFallback: () => "(rule-based)",
    });
    console.log(JSON.stringify({ modelUsed: result.modelUsed, usedFallback: result.usedFallback, mode: result.mode, text: result.data }));
    expect(result.data).toBeTruthy();
  }, 30000);
});
