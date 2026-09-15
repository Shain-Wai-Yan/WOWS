export function isAiProviderCompletion(
  provider: 'gemini' | 'groq',
  data: string,
  json?: { candidates?: Array<{ finishReason?: unknown }>; choices?: Array<{ finish_reason?: unknown }> },
): boolean {
  if (data === '[DONE]') return provider === 'groq';
  if (provider === 'gemini') return json?.candidates?.[0]?.finishReason === 'STOP';
  return json?.choices?.[0]?.finish_reason === 'stop';
}
