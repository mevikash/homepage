import { GoogleGenAI, Type } from '@google/genai';

const SAFE_MODELS = new Set([
  'gemini-4-hydrogen',
  'gemini-3.1-flash-lite',
  'gemini-3.1-pro-preview',
  'gemini-3-flash-preview',
]);

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

export function resolveSafeModelName(requested?: string): string {
  if (requested && SAFE_MODELS.has(requested)) return requested;
  return 'gemini-4-hydrogen';
}

export interface GeneratedProposal {
  title: string;
  summary: string;
  body: string;
  seoTitle: string;
  seoDescription: string;
  suggestedTags: string[];
  rationale: string;
}

export async function generateAcademicProposal(params: {
  taskType: string;
  prompt: string;
  context?: string;
  modelName?: string;
  systemPromptOverride?: string;
}): Promise<GeneratedProposal> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in server environment secrets.');
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const model = resolveSafeModelName(params.modelName);
  const systemInstruction = [
    'You are an editorial assistant for an academic digital headquarters.',
    'Generate accurate, scholarly draft proposals in structured JSON.',
    'Never fabricate fake citations, fake DOIs, or fake metrics.',
    params.systemPromptOverride || '',
  ]
    .filter(Boolean)
    .join('\n');

  const userPrompt = [
    `Task Type: ${params.taskType}`,
    `User Request: ${params.prompt}`,
    params.context ? `Reference Context:\n${params.context}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');

  const response = await ai.models.generateContent({
    model,
    contents: userPrompt,
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          summary: { type: Type.STRING },
          body: { type: Type.STRING },
          seoTitle: { type: Type.STRING },
          seoDescription: { type: Type.STRING },
          suggestedTags: { type: Type.ARRAY, items: { type: Type.STRING } },
          rationale: { type: Type.STRING },
        },
        required: ['title', 'summary', 'body', 'seoTitle', 'seoDescription', 'suggestedTags', 'rationale'],
      },
    },
  });

  const rawText = response.text || '{}';
  return JSON.parse(rawText) as GeneratedProposal;
}
