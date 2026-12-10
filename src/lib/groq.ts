import Groq from "groq-sdk";
import { z } from "zod";
import { getServerEnv } from "./env";

let groqClient: Groq | null = null;

function getGroqClient(): Groq | null {
  const env = getServerEnv();
  if (!env.GROQ_API_KEY) return null;
  if (!groqClient) {
    groqClient = new Groq({ apiKey: env.GROQ_API_KEY });
  }
  return groqClient;
}

export async function callGroqWithFallback<T>(options: {
  systemPrompt: string;
  userPrompt: string;
  schema: z.ZodType<T>;
  deterministicFallback: () => T;
}): Promise<{ data: T; usedFallback: boolean; modelUsed: string }> {
  const client = getGroqClient();
  if (!client) {
    return {
      data: options.deterministicFallback(),
      usedFallback: true,
      modelUsed: "deterministic",
    };
  }

  const env = getServerEnv();
  const models = [env.GROQ_MODEL, env.GROQ_FALLBACK_MODEL];

  for (const model of models) {
    try {
      const completion = await client.chat.completions.create({
        model,
        temperature: 0.1,
        max_tokens: 300,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: options.systemPrompt },
          { role: "user", content: options.userPrompt },
        ],
      });

      const raw = completion.choices[0]?.message?.content;
      if (!raw) continue;

      const parsedJson = JSON.parse(raw);
      const validated = options.schema.safeParse(parsedJson);
      if (validated.success) {
        return { data: validated.data, usedFallback: false, modelUsed: model };
      }
    } catch {
      // Try next model or fall back to deterministic
    }
  }

  return {
    data: options.deterministicFallback(),
    usedFallback: true,
    modelUsed: "deterministic",
  };
}
