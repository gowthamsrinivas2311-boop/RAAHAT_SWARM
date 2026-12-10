import { GoogleGenAI, FunctionCallingConfigMode, type Content, type FunctionDeclaration } from "@google/genai";
import { z } from "zod";
import { getServerEnv } from "./env";

export interface GenerateJsonOptions<T> {
  systemPrompt: string;
  userPrompt: string;
  schema: z.ZodType<T>;
  deterministicFallback: () => T;
  sessionId?: string;
  temperature?: number;
  maxOutputTokens?: number;
}

export interface GenerateTextOptions {
  systemPrompt?: string;
  userPrompt: string;
  deterministicFallback: () => string;
  sessionId?: string;
  temperature?: number;
  maxOutputTokens?: number;
}

export interface LlmTool<T = unknown> {
  name: string;
  description: string;
  schema: z.ZodType<T>;
  execute: (args: T) => Promise<unknown> | unknown;
}

export interface ToolLoopOptions<T> {
  systemPrompt: string;
  userPrompt: string;
  tools: LlmTool[];
  deterministicFallback: () => T;
  finalSchema?: z.ZodType<T>;
  sessionId?: string;
  maxSteps?: number;
}

export interface LlmResult<T> {
  data: T;
  usedFallback: boolean;
  modelUsed: string;
  mode: "gemini" | "deterministic";
}

const MAX_CONCURRENCY = 3;
const MAX_CALLS_PER_SESSION_PER_HOUR = 40;
const CACHE_TTL_MS = 10 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 8000;
const cache = new Map<string, { expiresAt: number; value: unknown }>();
const sessionCalls = new Map<string, { startedAt: number; count: number }>();
let activeCalls = 0;
const waiters: Array<() => void> = [];
let client: GoogleGenAI | null = null;

function getClient(): GoogleGenAI | null {
  const apiKey = getServerEnv().GEMINI_API_KEY;
  if (!apiKey) return null;
  client ??= new GoogleGenAI({ apiKey });
  return client;
}

async function acquire(sessionId?: string): Promise<() => void> {
  if (sessionId) {
    const now = Date.now();
    const current = sessionCalls.get(sessionId);
    if (!current || now - current.startedAt >= 60 * 60 * 1000) {
      sessionCalls.set(sessionId, { startedAt: now, count: 1 });
    } else if (current.count >= MAX_CALLS_PER_SESSION_PER_HOUR) {
      throw new Error("Gemini session call budget exceeded");
    } else {
      current.count += 1;
    }
  }
  if (activeCalls >= MAX_CONCURRENCY) {
    await new Promise<void>((resolve) => waiters.push(resolve));
  }
  activeCalls += 1;
  return () => {
    activeCalls -= 1;
    waiters.shift()?.();
  };
}

function warn(message: string, details?: unknown) {
  console.warn("[WARN] Gemini " + message, details ?? "");
}

function isRetryable(error: unknown): boolean {
  const text = error instanceof Error ? error.message : String(error);
  return /429|500|502|503|504|rate.?limit|unavailable/i.test(text);
}

async function withRetry<T>(model: string, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (!isRetryable(error)) throw error;
    warn("request failed for " + model + "; retrying once", error);
    await new Promise((resolve) => setTimeout(resolve, 150));
    return run();
  }
}

async function generate(model: string, options: {
  systemPrompt?: string;
  userPrompt: string;
  responseJsonSchema?: unknown;
  tools?: FunctionDeclaration[];
  contents?: Content[];
  temperature?: number;
  maxOutputTokens?: number;
}) {
  const ai = getClient();
  if (!ai) throw new Error("GEMINI_API_KEY is not configured");
  return withRetry(model, () => Promise.race([
    ai.models.generateContent({
      model,
      contents: options.contents ?? options.userPrompt,
      config: {
        systemInstruction: options.systemPrompt,
        temperature: options.temperature ?? 0.2,
        maxOutputTokens: options.maxOutputTokens ?? 300,
        ...(options.responseJsonSchema
          ? { responseMimeType: "application/json", responseJsonSchema: options.responseJsonSchema }
          : {}),
        ...(options.tools
          ? {
              tools: [{ functionDeclarations: options.tools }],
              toolConfig: { functionCallingConfig: { mode: FunctionCallingConfigMode.AUTO } },
            }
          : {}),
      },
    }),
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error("Gemini request timed out")), REQUEST_TIMEOUT_MS)),
  ]));
}

async function runWithModels<T>(
  sessionId: string | undefined,
  deterministicFallback: () => T,
  call: (model: string) => Promise<T>
): Promise<{ data: T; usedFallback: boolean; modelUsed: string; mode: "gemini" | "deterministic" }> {
  const env = getServerEnv();
  if (!getClient()) return { data: deterministicFallback(), usedFallback: true, modelUsed: "deterministic", mode: "deterministic" };
  let release: (() => void) | undefined;
  try {
    release = await acquire(sessionId);
    for (const model of [env.GEMINI_MODEL, env.GEMINI_FALLBACK_MODEL]) {
      try {
        return { data: await call(model), usedFallback: false, modelUsed: model, mode: "gemini" };
      } catch (error) {
        warn("model " + model + " unavailable", error);
      }
    }
  } catch (error) {
    warn("request budget or queue rejected the call", error);
  } finally {
    release?.();
  }
  return { data: deterministicFallback(), usedFallback: true, modelUsed: "deterministic", mode: "deterministic" };
}

export async function generateJson<T>(options: GenerateJsonOptions<T>): Promise<LlmResult<T>> {
  const key = "json:" + options.systemPrompt + ":" + options.userPrompt;
  const cached = cache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.value as LlmResult<T>;
  const result = await runWithModels(options.sessionId, options.deterministicFallback, async (model) => {
    const response = await generate(model, {
      systemPrompt: options.systemPrompt,
      userPrompt: options.userPrompt,
      responseJsonSchema: z.toJSONSchema(options.schema),
      temperature: options.temperature ?? 0.2,
      maxOutputTokens: options.maxOutputTokens ?? 160,
    });
    const raw = response.text?.trim();
    if (!raw) throw new Error("empty Gemini response");
    return options.schema.parse(JSON.parse(raw));
  });
  cache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, value: result });
  return result;
}

export async function generateText(options: GenerateTextOptions): Promise<LlmResult<string>> {
  const key = "text:" + (options.systemPrompt ?? "") + ":" + options.userPrompt;
  const cached = cache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.value as LlmResult<string>;
  const result = await runWithModels(options.sessionId, options.deterministicFallback, async (model) => {
    const response = await generate(model, options);
    const text = response.text?.trim();
    if (!text) throw new Error("empty Gemini response");
    return text;
  });
  cache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, value: result });
  return result;
}

export async function runToolLoop<T>(options: ToolLoopOptions<T>): Promise<LlmResult<T>> {
  const declarations = options.tools.map((tool) => ({
    name: tool.name,
    description: tool.description,
    parametersJsonSchema: z.toJSONSchema(tool.schema),
  }));
  return runWithModels(options.sessionId, options.deterministicFallback, async (model) => {
    let contents: Content[] = [{ role: "user", parts: [{ text: options.userPrompt }] }];
    for (let step = 0; step < (options.maxSteps ?? 6); step += 1) {
      const response = await generate(model, {
        systemPrompt: options.systemPrompt,
        userPrompt: options.userPrompt,
        contents,
        tools: declarations,
        maxOutputTokens: 300,
      });
      const candidate = response.candidates?.[0];
      if (!candidate?.content) throw new Error("empty or blocked Gemini response");
      contents = [...contents, candidate.content];
      const calls = response.functionCalls ?? candidate.content.parts?.flatMap((part) => part.functionCall ? [part.functionCall] : []) ?? [];
      if (calls.length === 0) {
        const raw = response.text?.trim();
        if (!raw) throw new Error("empty Gemini response");
        return options.finalSchema ? options.finalSchema.parse(JSON.parse(raw)) : (raw as T);
      }
      const results = [];
      for (const call of calls) {
        const tool = options.tools.find((item) => item.name === call.name);
        if (!tool) throw new Error("unknown Gemini tool " + call.name);
        const parsed = tool.schema.safeParse(call.args ?? {});
        if (!parsed.success) throw new Error("invalid arguments for Gemini tool " + call.name);
        results.push({ functionResponse: { name: call.name, response: { result: await tool.execute(parsed.data) } } });
      }
      contents = [...contents, { role: "user", parts: results }];
    }
    throw new Error("Gemini tool loop exceeded maximum steps");
  });
}

export function __resetLlmForTests() {
  cache.clear();
  sessionCalls.clear();
  activeCalls = 0;
  waiters.length = 0;
  client = null;
}

export function __setGeminiClientForTests(value: GoogleGenAI | null) {
  client = value;
}
