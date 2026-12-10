# RAAHAT SWARM — Prompt Strategy & Architecture Notes

## Core Design Principle
**Deterministic code does geometry, math, and database work. The LLM does reasoning and concise narration.**
Every LLM call is wrapped in `callGroqWithFallback` (`src/lib/groq.ts`), which:
1. Calls `GROQ_MODEL` (primary 70B model) with `response_format: { type: "json_object" }`.
2. Falls back to `GROQ_FALLBACK_MODEL` (smaller fast model) on rate limit or error.
3. Validates output with `zod`. On any failure, falls back to a deterministic default so the pipeline never stalls.

## Agent Prompts
- **DRISHTI**: `"You are DRISHTI, a disaster weather monitor. Return JSON: {\"summary\": \"<one concise sentence>\"}."`
- **SARATHI**: `"You are SARATHI, the relief orchestrator. Return JSON: {\"rationale\": \"<one concise sentence summarizing the dispatch>\"}."`
