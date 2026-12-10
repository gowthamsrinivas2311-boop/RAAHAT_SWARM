import { generateText } from "../src/lib/llm";

const result = await generateText({
  systemPrompt: "You are a test probe. Answer with one short sentence.",
  userPrompt: "Say Gemini is connected.",
  deterministicFallback: () => "(rule-based)",
});

console.log(JSON.stringify({
  modelUsed: result.modelUsed,
  usedFallback: result.usedFallback,
  mode: result.mode,
  text: result.data,
}));
