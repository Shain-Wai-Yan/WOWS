/* eslint-disable @typescript-eslint/no-explicit-any -- handles untyped AI SDK + watchlist/news JSON */
import { NextRequest, NextResponse } from 'next/server';
import { getWatchlistItems } from '@/lib/actions/watchlist.actions';
import { getNews } from '@/lib/actions/finnhub.actions';
import { getAuth } from '@/lib/better-auth/auth';
import { headers } from 'next/headers';

export const maxDuration = 60; 

interface Message {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

interface AnalystRequest {
  messages: Message[];
  model: string;
  includeContext?: boolean;
}

const getKeys = (envVar: string) => (process.env[envVar] || '').split(',').map(k => k.trim()).filter(Boolean);

export async function POST(req: NextRequest) {
  try {
    const { messages, model, includeContext }: AnalystRequest = await req.json();
    
    let contextString = '';
    if (includeContext) {
      try {
        const auth = await getAuth();
        const session = await auth.api.getSession({ headers: await headers() });
        
        if (session?.user) {
          const [watchlist, news] = await Promise.all([
            getWatchlistItems(),
            getNews([]).catch(() => [])
          ]);
          
          if (watchlist.length > 0) {
            contextString += '\n\n### User Watchlist:\n';
            watchlist.forEach(item => {
              contextString += `- ${item.symbol} (${item.company}): ${item.priceFormatted} ${item.changeFormatted}\n`;
            });
          }
          
          if (news.length > 0) {
            contextString += '\n\n### Recent Market News:\n';
            news.slice(0, 5).forEach(article => {
              contextString += `- **${article.headline}** (${article.source})\n`;
            });
          }
        }
      } catch (err) {
        console.error('[v0] Error gathering context:', err);
      }
    }
    
    // Create system message with context at the beginning (prevents context ghosting)
    // NEW CODE - PASTE THIS
const baseSystemPrompt = "You are a professional financial analyst for WOWS (Wolves of Wall Street). Provide concise, actionable insights.";

const systemContent = contextString 
  ? `${baseSystemPrompt} Here is the current market context:\n${contextString}`
  : baseSystemPrompt;

const contextualMessages = [
  { role: 'system' as any, content: systemContent },
  ...messages.filter(msg => msg.role !== 'system')
];
    
    const isGeminiPrimary = model.startsWith('gemini');
    
    const providerQueue = isGeminiPrimary 
      ? [{ name: 'gemini', keys: getKeys('GOOGLE_API_KEYS') }, { name: 'groq', keys: getKeys('GROQ_API_KEYS') }]
      : [{ name: 'groq', keys: getKeys('GROQ_API_KEYS') }, { name: 'gemini', keys: getKeys('GOOGLE_API_KEYS') }];

    let finalResponse: Response | null = null;
    let activeType: 'gemini' | 'groq' = 'gemini';

    providerLoop: for (const provider of providerQueue) {
      for (let i = 0; i < provider.keys.length; i++) {
        const apiKey = provider.keys[i];
        
        // ❗ 2️⃣ ABORT CONTROLLER (Hardened Timeout)
        const abortController = new AbortController();
        const timeoutId = setTimeout(() => abortController.abort(), 25000);

        let apiUrl = '';
        let requestBody: any = {};
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };

        if (provider.name === 'gemini') {
          const googleModelId = model.includes('pro') ? 'gemini-3-flash-preview' : 'gemini-2.5-flash-lite';
          apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${googleModelId}:streamGenerateContent?key=${apiKey}`;
          requestBody = {
            contents: contextualMessages.map(msg => ({
              role: msg.role === 'user' ? 'user' : 'model',
              parts: [{ text: msg.content }]
            })),
            generationConfig: {
              temperature: 0.7,
              ...(googleModelId.includes('gemini-3') ? { thinkingConfig: { thinkingLevel: "MEDIUM" } } : {})
            }
          };
        } else {
  // Configured for GPT-OSS 120B with Native Web Search
  apiUrl = 'https://api.groq.com/openai/v1/chat/completions';
  headers['Authorization'] = `Bearer ${apiKey}`;
  
  requestBody = { 
    model: 'openai/gpt-oss-120b', 
    messages: contextualMessages, 
    stream: true,
    // Enable Built-in Browser Search
    tools: [{ type: 'browser_search' }],
    // Critical: Tell Groq to include the thinking process in the stream
    include_reasoning: true, 
    // Reasoning models need a bit more time/effort for financial research
    reasoning_effort: 'high', 
    temperature: 0.5 
  };
}

        try {
          const res = await fetch(apiUrl, { 
            method: 'POST', 
            headers, 
            body: JSON.stringify(requestBody),
            signal: abortController.signal // Link AbortSignal
          });

          clearTimeout(timeoutId); // Clean up timeout on success/fail

          if (res.ok) {
            finalResponse = res;
            activeType = provider.name as 'gemini' | 'groq';
            break providerLoop;
          }
          
          if (res.status === 429 || res.status >= 500) continue; 
        } catch (e: any) {
          if (e.name === 'AbortError') console.warn(`[WOWS] ${provider.name} Key #${i+1} timed out.`);
          continue; 
        }
      }
    }

    if (!finalResponse) throw new Error("All keys exhausted.");

    const encoder = new TextEncoder();
    const decoder = new TextDecoder();

    const stream = new ReadableStream({
      async start(controller) {
        const reader = finalResponse!.body?.getReader();
        if (!reader) return controller.close();

        let buffer = '';
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            buffer += decoder.decode(value, { stream: true });

            if (activeType === 'gemini') {
              // ❗ 1️⃣ HARDENED GEMINI PARSING
              // Only parse if we have a full object and it looks like a Gemini chunk
              if (!buffer.includes('"candidates"')) continue;

              let start = buffer.indexOf('{');
              while (start !== -1) {
                let braceCount = 0;
                let end = -1;
                for (let i = start; i < buffer.length; i++) {
                  if (buffer[i] === '{') braceCount++;
                  else if (buffer[i] === '}') braceCount--;
                  if (braceCount === 0) { end = i; break; }
                }
                
                if (end !== -1) {
                  const jsonStr = buffer.substring(start, end + 1);
                  try {
                    const json = JSON.parse(jsonStr);
                    const text = json.candidates?.[0]?.content?.parts?.[0]?.text;
                    if (text) controller.enqueue(encoder.encode(text));
                  } catch (e) { /* Partial or malformed JSON */ }
                  buffer = buffer.substring(end + 1);
                  start = buffer.indexOf('{');
                } else break;
              }
            } else {
  // GROQ SSE Parser for Reasoning Models
  const lines = buffer.split('\n');
  buffer = lines.pop() || '';
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('data: ')) {
      try {
        const json = JSON.parse(trimmed.slice(6));
        const delta = json.choices?.[0]?.delta;

        // 1. Capture "Thinking/Searching" tokens
        if (delta?.reasoning) {
  // Wrap reasoning in custom tags for the frontend to handle
  controller.enqueue(encoder.encode(`\n[THOUGHT]${delta.reasoning}[/THOUGHT]\n`));
}

        // 2. Capture the actual "Answer" tokens
        if (delta?.content) {
          controller.enqueue(encoder.encode(delta.content));
        }
      } catch (e) {
        // Handle potential malformed JSON chunks gracefully
      }
    }
  }
}
          }
        } catch (err) {
          controller.error(err);
        } finally {
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-cache',
        'X-LLM-Provider': activeType, // ◾ UX transparency header
      },
    });

  } catch (error: any) {
    return NextResponse.json({ error: 'Service Unavailable' }, { status: 503 });
  }
}
