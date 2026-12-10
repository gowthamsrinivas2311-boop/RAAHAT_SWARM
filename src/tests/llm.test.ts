import { describe, expect, it, vi, beforeEach } from "vitest";
import { z } from "zod";
import {
  __resetLlmForTests,
  __setGeminiClientForTests,
  generateJson,
  runToolLoop,
} from "@/lib/llm";

const schema = z.object({ ok: z.boolean() });

beforeEach(() => {
  process.env.GEMINI_API_KEY = "test-key";
  process.env.GEMINI_MODEL = "primary-model";
  process.env.GEMINI_FALLBACK_MODEL = "fallback-model";
  __resetLlmForTests();
});

it("runs a validated Gemini function-calling loop", async () => {
  const generateContent = vi
    .fn()
    .mockResolvedValueOnce({
      candidates: [{ content: { role: "model", parts: [{ functionCall: { name: "add", args: { value: 2 } } }] } }],
      functionCalls: [{ name: "add", args: { value: 2 } }],
    })
    .mockResolvedValueOnce({ text: '{"ok":true}', candidates: [{ content: { role: "model", parts: [{ text: "done" }] } }] });
  __setGeminiClientForTests({ models: { generateContent } } as never);

  const result = await runToolLoop({
    systemPrompt: "Use tools.",
    userPrompt: "Add two.",
    tools: [{ name: "add", description: "Adds", schema: z.object({ value: z.number() }), execute: (args: unknown) => ({ total: (args as { value: number }).value + 1 }) }],
    finalSchema: schema,
    deterministicFallback: () => ({ ok: false }),
  });

  expect(result.data).toEqual({ ok: true });
  expect(generateContent).toHaveBeenCalledTimes(2);
});

it("falls back when Gemini returns invalid tool arguments", async () => {
  __setGeminiClientForTests({
    models: {
      generateContent: vi.fn().mockResolvedValue({
        candidates: [{ content: { role: "model", parts: [{ functionCall: { name: "add", args: { value: "bad" } } }] } }],
        functionCalls: [{ name: "add", args: { value: "bad" } }],
      }),
    },
  } as never);
  const result = await runToolLoop({
    systemPrompt: "Use tools.",
    userPrompt: "Add.",
    tools: [{ name: "add", description: "Adds", schema: z.object({ value: z.number() }), execute: () => ({}) }],
    deterministicFallback: () => ({ ok: false }),
  });
  expect(result.usedFallback).toBe(true);
  expect(result.data).toEqual({ ok: false });
});

it("tries the primary twice, then the fallback model after a retryable error", async () => {
  const generateContent = vi.fn()
    .mockRejectedValueOnce(new Error("429 rate limit"))
    .mockRejectedValueOnce(new Error("503 unavailable"))
    .mockResolvedValueOnce({ text: '{"ok":true}' });
  __setGeminiClientForTests({ models: { generateContent } } as never);
  const result = await generateJson({
    systemPrompt: "JSON",
    userPrompt: "Return ok",
    schema,
    deterministicFallback: () => ({ ok: false }),
  });
  expect(result.data).toEqual({ ok: true });
  expect(result.modelUsed).toBe("fallback-model");
  expect(generateContent).toHaveBeenCalledTimes(3);
});

it("uses deterministic output for empty responses", async () => {
  __setGeminiClientForTests({ models: { generateContent: vi.fn().mockResolvedValue({ text: "" }) } } as never);
  const result = await generateJson({
    systemPrompt: "JSON",
    userPrompt: "Return ok",
    schema,
    deterministicFallback: () => ({ ok: false }),
  });
  expect(result.usedFallback).toBe(true);
  expect(result.data).toEqual({ ok: false });
});
