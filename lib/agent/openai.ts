import OpenAI from 'openai';

export function createOpenAI() {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error('OPENAI_API_KEY is not set');
  return new OpenAI({ apiKey });
}

export const MODEL = process.env.OPENAI_MODEL || 'gpt-4o-mini';


