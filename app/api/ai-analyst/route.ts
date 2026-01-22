import { NextRequest, NextResponse } from 'next/server';

export const maxDuration = 30;

interface Message {
  role: 'user' | 'assistant';
  content: string;
}

export async function POST(req: NextRequest) {
  try {
    const { messages, model }: { messages: Message[]; model: string } = await req.json();

    console.log('[WOWS] AI Analyst request:', { model, messageCount: messages.length });

    let apiUrl = '';
    let apiKey = '';
    let requestBody: any = {};

    /**
     * SECTION 1: API CONFIGURATION
     * -------------------------------------------------------------------------
     */
    if (model === 'groq') {
      apiUrl = 'https://api.groq.com/openai/v1/chat/completions';
      apiKey = process.env.GROQ_API_KEY!;
      requestBody = {
        model: 'llama-3.3-70b-versatile', // This is the smartest free model on Groq
        messages,
        stream: true,
      };
    }
    else if (model.startsWith('gemini')) {
      const modelMap: Record<string, string> = {
        'gemini-lite': 'gemini-2.5-flash-lite', 
        // FIX: We must use the specific 'preview' ID to enable Thinking for free
        'gemini-pro': 'gemini-3-flash-preview', 
      };

      const googleModelId = modelMap[model] || 'gemini-2.5-flash-lite';
      apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${googleModelId}:streamGenerateContent?key=${process.env.GOOGLE_GENERATIVE_AI_API_KEY}`;

      const contents = messages.map(msg => ({
        role: msg.role === 'user' ? 'user' : 'model',
        parts: [{ text: msg.content }]
      }));

      const generationConfig: any = {
        temperature: 0.7,
        maxOutputTokens: 2048,
      };

      /**
       * DYNAMIC THINKING CONFIGURATION
       */
      if (googleModelId.includes('gemini-3')) {
        // This only works if the ID is a preview/exp model
        generationConfig.thinkingConfig = { thinkingLevel: "MEDIUM" };
      } else {
        generationConfig.thinkingConfig = { 
          includeThoughts: true, 
          thinkingBudget: 0 
        };
      }

      requestBody = { contents, generationConfig };
    }
    
    /**
     * SECTION 2: FETCH EXECUTION
     */
    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: model.startsWith('gemini') 
        ? { 'Content-Type': 'application/json' }
        : {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${apiKey}`,
          },
      body: JSON.stringify(requestBody),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('[WOWS] API error:', errorText);
      throw new Error(`API request failed: ${response.statusText}`);
    }

   /**
     * SECTION 3: REFINED STREAMING RESPONSE HANDLING
     */
    const encoder = new TextEncoder();
    const decoder = new TextDecoder();

    const stream = new ReadableStream({
      async start(controller) {
        const reader = response.body?.getReader();
        if (!reader) {
          controller.close();
          return;
        }

        let buffer = '';
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            buffer += decoder.decode(value, { stream: true });

            if (model.startsWith('gemini')) {
              // GEMINI REPAIR LOGIC
              let startBracket = buffer.indexOf('{');
              while (startBracket !== -1) {
                let braceCount = 0;
                let endBracket = -1;

                for (let i = startBracket; i < buffer.length; i++) {
                  if (buffer[i] === '{') braceCount++;
                  else if (buffer[i] === '}') braceCount--;
                  if (braceCount === 0) {
                    endBracket = i;
                    break;
                  }
                }

                if (endBracket !== -1) {
                  const jsonStr = buffer.substring(startBracket, endBracket + 1);
                  try {
                    const json = JSON.parse(jsonStr);
                    const text = json.candidates?.[0]?.content?.parts?.[0]?.text;
                    if (text) {
                      controller.enqueue(encoder.encode(text));
                    }
                  } catch (e) {
                    // console.log("Partial JSON, waiting...");
                  }
                  // Move buffer forward no matter what to prevent infinite loops
                  buffer = buffer.substring(endBracket + 1);
                  startBracket = buffer.indexOf('{');
                } else {
                  // No closing bracket found yet, wait for next chunk
                  break; 
                }
              }
            } else {
              // GROQ / LLAMA LOGIC (Keep as is, it's usually stable)
              const lines = buffer.split('\n');
              buffer = lines.pop() || '';
              for (const line of lines) {
                const trimmed = line.trim();
                if (trimmed.startsWith('data: ')) {
                  try {
                    const json = JSON.parse(trimmed.slice(6));
                    const text = json.choices?.[0]?.delta?.content;
                    if (text) controller.enqueue(encoder.encode(text));
                  } catch (e) {}
                }
              }
            }
          }
        } catch (error) {
          controller.error(error);
        } finally {
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
      },
    });
  } catch (error) {
    console.error('[WOWS] AI Analyst error:', error);
    return NextResponse.json(
      { error: 'Failed to process request' },
      { status: 500 }
    );
  }
}