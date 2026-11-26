import { GoogleGenAI } from "@google/genai";
import { SimulationTextGenerator } from "../../application/services/ai/simulationanswerservice";

interface ProviderEnvironment {
  GEMINI_API_KEY?: string;
  GROQ_API_KEY?: string;
  OPENROUTER_API_KEY?: string;
}

interface TextProvider {
  apiKey: string;
  generate: (prompt: string, apiKey: string) => Promise<string>;
}

const configuredKey = (value?: string): string | undefined => {
  const key = value?.trim();
  return key || undefined;
};

const requireNonEmptyText = (value: unknown): string => {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error("Text provider returned an empty response");
  }
  return value.trim();
};

const responseError = (status: number): Error =>
  new Error(`Text generation request failed with HTTP ${status}`);

const generateWithGemini = async (
  prompt: string,
  apiKey: string,
): Promise<string> => {
  const ai = new GoogleGenAI({ apiKey });
  const response = await ai.models.generateContent({
    model: "gemini-3.5-flash-lite",
    contents: prompt,
    config: { temperature: 0.2 },
  });
  return requireNonEmptyText(response.text);
};

const generateWithGroq = async (
  prompt: string,
  apiKey: string,
): Promise<string> => {
  const response = await fetch(
    "https://api.groq.com/openai/v1/chat/completions",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "llama-3.3-70b-versatile",
        messages: [{ role: "user", content: prompt }],
        temperature: 0.2,
      }),
    },
  );

  if (!response.ok) throw responseError(response.status);
  const data = (await response.json()) as any;
  return requireNonEmptyText(data?.choices?.[0]?.message?.content);
};

const generateWithOpenRouter = async (
  prompt: string,
  apiKey: string,
): Promise<string> => {
  const response = await fetch(
    "https://openrouter.ai/api/v1/chat/completions",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "HTTP-Referer": "https://softtechai.onrender.com",
        "X-Title": "SoftTech AI Simulation Answer",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemma-4-31b-it:free",
        messages: [{ role: "user", content: prompt }],
        temperature: 0.2,
      }),
    },
  );

  if (!response.ok) throw responseError(response.status);
  const data = (await response.json()) as any;
  return requireNonEmptyText(data?.choices?.[0]?.message?.content);
};

const providerChain = (environment: ProviderEnvironment): TextProvider[] => {
  const providers: TextProvider[] = [];
  const geminiKey = configuredKey(environment.GEMINI_API_KEY);
  const groqKey = configuredKey(environment.GROQ_API_KEY);
  const openRouterKey = configuredKey(environment.OPENROUTER_API_KEY);

  if (geminiKey) {
    providers.push({ apiKey: geminiKey, generate: generateWithGemini });
  }
  if (groqKey) {
    providers.push({ apiKey: groqKey, generate: generateWithGroq });
  }
  if (openRouterKey) {
    providers.push({ apiKey: openRouterKey, generate: generateWithOpenRouter });
  }

  return providers;
};

/**
 * Server-only conversational text generator. Providers are attempted in the
 * same configured priority used by schema analysis, but provider identities and
 * failures never cross this boundary.
 */
export const createServerSimulationTextGenerator = (
  environment: ProviderEnvironment = process.env,
): SimulationTextGenerator => {
  return async (prompt: string): Promise<string | undefined> => {
    for (const provider of providerChain(environment)) {
      try {
        return await provider.generate(prompt, provider.apiKey);
      } catch {
        // Continue to the next configured provider without exposing internals.
      }
    }
    return undefined;
  };
};

export const serverSimulationTextGenerator: SimulationTextGenerator = (prompt) =>
  createServerSimulationTextGenerator(process.env)(prompt);
