import { describe, expect, it } from 'vitest';
import { isAiProviderCompletion } from '../lib/ai-analyst/stream-completion';

describe('AI provider stream completion', () => {
  it('accepts explicit terminal markers from both providers', () => {
    expect(isAiProviderCompletion('groq', '[DONE]')).toBe(true);
    expect(isAiProviderCompletion('groq', '{}', { choices: [{ finish_reason: 'stop' }] })).toBe(true);
    expect(isAiProviderCompletion('gemini', '{}', { candidates: [{ finishReason: 'STOP' }] })).toBe(true);
  });

  it('rejects ordinary content and an unexplained EOF', () => {
    expect(isAiProviderCompletion('groq', '{}', { choices: [{ finish_reason: null }] })).toBe(false);
    expect(isAiProviderCompletion('gemini', '{}', { candidates: [{}] })).toBe(false);
  });

  it('does not treat output limits or safety stops as complete answers', () => {
    expect(isAiProviderCompletion('gemini', '{}', { candidates: [{ finishReason: 'MAX_TOKENS' }] })).toBe(false);
    expect(isAiProviderCompletion('gemini', '{}', { candidates: [{ finishReason: 'SAFETY' }] })).toBe(false);
    expect(isAiProviderCompletion('groq', '{}', { choices: [{ finish_reason: 'length' }] })).toBe(false);
    expect(isAiProviderCompletion('gemini', '[DONE]')).toBe(false);
  });
});
