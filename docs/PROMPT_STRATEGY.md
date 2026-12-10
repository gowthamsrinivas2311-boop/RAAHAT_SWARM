# RAAHAT SWARM — Prompt Strategy & Architecture Notes

## Core Design Principle
**Deterministic code does geometry, math, and database work. The LLM does reasoning and concise narration.**
Every LLM call is wrapped in the provider-agnostic Gemini adapter (`src/lib/llm.ts`), which:
1. Calls `GEMINI_MODEL` with structured JSON output.
2. Retries once, then falls back to `GEMINI_FALLBACK_MODEL` and finally deterministic logic on rate limit or error.
3. Validates output with `zod`. On any failure, falls back to a deterministic default so the pipeline never stalls.

## Agent Prompts
- **DRISHTI**: `"You are DRISHTI, a disaster weather monitor. Return JSON: {\"summary\": \"<one concise sentence>\"}."`
- **SARATHI**: `"You are SARATHI, the relief orchestrator. Return JSON: {\"rationale\": \"<one concise sentence summarizing the dispatch>\"}."`
