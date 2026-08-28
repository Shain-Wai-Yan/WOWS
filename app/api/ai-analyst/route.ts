/* eslint-disable @typescript-eslint/no-explicit-any -- handles untyped AI SDK + watchlist/news JSON */
import { NextRequest, NextResponse } from 'next/server';
import { getWatchlistItems } from '@/lib/actions/watchlist.actions';
import { getNews } from '@/lib/actions/finnhub.actions';
import { getSessionUserId } from '@/lib/better-auth/session';
import { connectToDatabase } from '@/database/mongoose';
import { PaperAccountModel, PaperPositionModel } from '@/database/models/paperTrading.model';
import { getPricesForSymbols } from '@/lib/paper-trading/pricing';
import { valuePortfolio, type PositionState } from '@/lib/paper-trading/engine';
import { isAiRateLimited } from '@/lib/redis/rate-limit';
import { getCachedAiResponse, setCachedAiResponse } from '@/lib/redis/ai-cache';
import { z } from 'zod';

export const maxDuration = 60;
const MAX_REQUEST_BYTES = 256 * 1024;

const analystRequestSchema = z.object({
  messages: z.array(z.object({
    role: z.enum(['user', 'assistant']),
    content: z.string().trim().min(1).max(12_000),
  })).min(1).max(40),
  model: z.enum(['gemini-lite', 'gemini-flash', 'gemini-pro', 'groq', 'gemini', 'gemini-2.5-flash-lite']),
  includeContext: z.boolean().optional().default(false),
  clientAnalytics: z.unknown().optional(),
}).superRefine((value, ctx) => {
  const total = value.messages.reduce((sum, message) => sum + message.content.length, 0);
  if (total > 100_000) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Conversation is too large', path: ['messages'] });
  }
});

const getKeys = (envVar: string) => (process.env[envVar] || '').split(',').map(k => k.trim()).filter(Boolean);

const usd = (n: number) =>
  n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

/**
 * The user's paper portfolio, as a compact context block.
 *
 * Read-only on purpose: this must **not** call `getPortfolio()`. That action
 * fills resting orders and can liquidate positions, so routing it through here
 * would mean asking the analyst a question could place trades. Reads the
 * account and positions directly and values them with the pure engine instead.
 *
 * Portfolio weight is the field that earns its place — it is what turns "you
 * hold Tesla" into "you already have 35% of your book in Tesla", which is the
 * only version of the answer worth reading.
 *
 * Kept tight because of the Gemini branch below: it maps every non-user role to
 * `'model'`, so the system message becomes a pseudo-model turn rather than a
 * `systemInstruction`. Everything added here grows that turn.
 */
async function buildPortfolioContext(userId: string, clientAnalytics?: any): Promise<string> {
  await connectToDatabase();

  const [account, positionDocs] = await Promise.all([
    PaperAccountModel.findOne({ userId }).lean(),
    PaperPositionModel.find({ userId }).lean(),
  ]);
  if (!account) return '';

  const positions: PositionState[] = (positionDocs as any[]).map((p) => ({
    symbol: String(p.symbol),
    assetType: p.assetType,
    quantity: p.quantity,
    avgCost: p.avgCost,
  }));

  const prices = await getPricesForSymbols(
    positions.map((p) => ({ symbol: p.symbol, assetType: p.assetType })),
  );
  const v = valuePortfolio((account as any).cash, (account as any).startingCash, positions, prices);

  let block = '\n\n### User Paper Portfolio:\n';
  block += `Equity ${usd(v.equity)} · Cash ${usd(v.cash)} · Buying power ${usd(v.buyingPower)} · `;
  block += `Total return ${v.totalReturnPercent >= 0 ? '+' : ''}${v.totalReturnPercent.toFixed(2)}%\n`;

  if (v.positions.length === 0) {
    block += 'No open positions — the account is entirely in cash.\n';
    return block;
  }

  if (v.marginCall) block += '⚠️ This account is below its maintenance margin requirement.\n';

  for (const p of v.positions) {
    const direction = p.quantity < 0 ? 'SHORT ' : '';
    block +=
      `- ${direction}${p.symbol}: ${p.quantity} @ avg ${usd(p.avgCost)}, now ${usd(p.price)} — ` +
      `${usd(p.marketValue)} (${p.portfolioWeight.toFixed(1)}% of book), ` +
      `unrealized ${p.unrealizedPnl >= 0 ? '+' : ''}${usd(p.unrealizedPnl)} ` +
      `(${p.unrealizedPnlPercent >= 0 ? '+' : ''}${p.unrealizedPnlPercent.toFixed(1)}%)\n`;

    if (clientAnalytics && clientAnalytics.positions && clientAnalytics.positions[p.symbol]) {
      const a = clientAnalytics.positions[p.symbol];
      if (a.technicals) {
        block += `   Technicals: Trend=${a.technicals.trend || 'N/A'}, RSI=${a.technicals.rsi14?.toFixed(1) || 'N/A'}, MACD=${a.technicals.macd?.value?.toFixed(2) || 'N/A'}\n`;
      }
      if (a.risk) {
        block += `   Risk: Beta=${a.risk.beta?.value?.toFixed(2) || 'N/A'}, VaR(95%)=${usd(a.risk.positionVaR95?.value || 0)}\n`;
      }
      if (a.fundamentals) {
        block += `   Fundamentals: P/E=${a.fundamentals.peRatio?.toFixed(1) || 'N/A'}, Yield=${(a.fundamentals.dividendYield || 0).toFixed(2)}%\n`;
      }
    }
  }

  if (clientAnalytics && clientAnalytics.portfolioRisk) {
    block += `\n### Overall Portfolio Risk Analysis:\n`;
    block += `- Portfolio VaR(95%): ${usd(clientAnalytics.portfolioRisk.portfolioVaR95?.value || 0)}\n`;
    block += `- Sharpe Ratio: ${clientAnalytics.portfolioRisk.portfolioSharpe?.value?.toFixed(2) || 'N/A'}\n`;
  }


  return block;
}

export async function POST(req: NextRequest) {
  // Before the body is even read. `proxy.ts` excludes `/api` and nothing else
  // checked, so an unauthenticated POST here used to reach the providers and
  // spend a Gemini or Groq key. The page itself is already gated; this closes
  // direct requests, and the stale-cookie case `getSessionUserId` documents.
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: 'Sign in to use the AI analyst.' }, { status: 401 });
  }

  // Rate limit: 10 AI requests per user per 60 seconds. Fail-open when Redis
  // is unavailable — the request proceeds normally without a Redis connection.
  if (await isAiRateLimited(userId)) {
    return NextResponse.json(
      { error: 'You\'re sending requests too fast. Please wait a moment before trying again.' },
      { status: 429 },
    );
  }

  try {
    const contentLength = Number(req.headers.get('content-length') ?? 0);
    if (contentLength > MAX_REQUEST_BYTES) {
      return NextResponse.json({ error: 'Request too large' }, { status: 413 });
    }
    const payload = await req.json();
    if (JSON.stringify(payload).length > MAX_REQUEST_BYTES) {
      return NextResponse.json({ error: 'Request too large' }, { status: 413 });
    }
    const parsed = analystRequestSchema.safeParse(payload);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid analyst request' }, { status: 400 });
    }
    const { messages, model, includeContext, clientAnalytics } = parsed.data;

    let contextString = '';
    if (includeContext) {
      // Pre-warm the connection before parallel context fetches. Without this,
      // getWatchlistItems() and buildPortfolioContext() both call connectToDatabase()
      // concurrently on a cold start, racing to set cached.promise — the singleton
      // handles it correctly but wastes one connection attempt. One warm call here
      // means both reuse the already-established connection for free.
      await connectToDatabase().catch(() => {});

      // Each source is caught on its own: a Finnhub hiccup should cost the
      // answer its news, not its portfolio. The whole block was previously one
      // try/catch, so the first failure discarded everything after it.
      const [watchlist, news, portfolio] = await Promise.all([
        getWatchlistItems().catch(() => []),
        getNews([]).catch(() => []),
        buildPortfolioContext(userId, clientAnalytics).catch((err) => {
          console.error('[ai-analyst] portfolio context failed:', err);
          return '';
        }),
      ]);

      contextString += portfolio;

      if (watchlist.length > 0) {
        contextString += '\n\n### User Watchlist:\n';
        watchlist.forEach(item => {
          contextString += `- ${item.symbol} (${item.company}): ${item.priceFormatted} ${item.changeFormatted}\n`;
        });
      }

      if (news.length > 0) {
        contextString += '\n\n### Recent Market News:\n';
        news.slice(0, 5).forEach(article => {
          const published = article.datetime
            ? new Date(article.datetime * 1000).toISOString().slice(0, 10)
            : 'Date unavailable';
          contextString +=
            `\n#### ${article.headline}\n` +
            `Summary: ${article.summary || 'No summary available'}\n` +
            `Source: ${article.source || 'Unknown source'} · Published: ${published}\n` +
            `Link: ${article.url || 'Unavailable'}\n`;
        });
      }
    }

    // Create system message with context at the beginning (prevents context ghosting)
    // NEW CODE - PASTE THIS
// The portfolio clause is new alongside the portfolio context block. Without it
// the model reads a holdings list and answers as if real money were at stake;
// naming it a practice account keeps the framing honest and keeps the answers
// about the reasoning, which is the part that transfers.
const baseSystemPrompt =
  "You are a professional financial analyst for WOWS (Wolves of Wall Street). Provide concise, actionable insights. " +
  "Any portfolio shown to you is a simulated paper-trading account, not real money — discuss it as practice, and never present your analysis as personalised financial advice. " +
  "Use the supplied news summaries as factual context, mention the source when discussing a story, and do not invent details that are not present in the supplied context.";

const systemContent = contextString 
  ? `${baseSystemPrompt} Here is the current market context:\n${contextString}`
  : baseSystemPrompt;

const contextualMessages = [
  { role: 'system' as any, content: systemContent },
  ...messages
];
    
    const isGeminiPrimary = model.startsWith('gemini');

    // AI response cache — context-free questions only. Portfolio-context
    // responses are user-specific and time-sensitive; never cache those.
    // Only cache genuinely standalone questions. A multi-turn conversation can
    // contain user-specific context even when portfolio context is disabled.
    const cacheableConversation = !includeContext && messages.length === 1 && messages[0].role === 'user'
      ? JSON.stringify(messages)
      : '';
    if (cacheableConversation) {
      const cached = await getCachedAiResponse(model, cacheableConversation);
      if (cached) {
        // Stream the cached response so the frontend sees the same streaming
        // experience rather than a jarring instant full-text flash.
        const encoder = new TextEncoder();
        const cachedStream = new ReadableStream({
          start(controller) {
            controller.enqueue(encoder.encode(cached));
            controller.close();
          },
        });
        return new Response(cachedStream, {
          headers: {
            'Content-Type': 'text/plain; charset=utf-8',
            'Cache-Control': 'no-cache',
            'X-LLM-Provider': 'cache',
          },
        });
      }
    }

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

    // Accumulate the full response text so we can write it to the AI cache
    // after streaming completes (context-free questions only).
    let accumulatedResponse = '';
    const shouldCache = Boolean(cacheableConversation);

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
                    if (text) {
                      controller.enqueue(encoder.encode(text));
                      if (shouldCache) accumulatedResponse += text;
                    }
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
                      if (shouldCache) accumulatedResponse += delta.content;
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
          // Write the completed response to Redis cache. Fire-and-forget:
          // a Redis failure here must never affect the streaming response.
          if (shouldCache && accumulatedResponse) {
            setCachedAiResponse(model, cacheableConversation, accumulatedResponse).catch(() => {});
          }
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
