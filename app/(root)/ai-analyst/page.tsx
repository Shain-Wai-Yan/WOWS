'use client';

import React, { useState, useRef, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card } from '@/components/ui/card';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

const MODELS = [
  { id: 'gemini-lite', name: 'Gemini 2.5 Lite (Free - 1,000 req/day)', color: 'text-green-500' },
  { id: 'gemini-pro', name: 'Gemini 3 Flash (Free - Fast Thinking)', color: 'text-blue-500' },
  { id: 'groq', name: 'Llama 3.3 70B (Free - Smartest Logic)', color: 'text-orange-500' },
];

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
}

export default function AIAnalystPage() {
  const [input, setInput] = useState('');
  const [selectedModel, setSelectedModel] = useState(MODELS[0].id);
  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isLoading) return;

    const userMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: input.trim(),
    };

    setMessages((prev) => [...prev, userMessage]);
    setInput('');
    setIsLoading(true);

    const assistantMessage: Message = {
      id: (Date.now() + 1).toString(),
      role: 'assistant',
      content: '',
    };

    setMessages((prev) => [...prev, assistantMessage]);

    try {
      const response = await fetch('/api/ai-analyst', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: [...messages, userMessage].map(m => ({
            role: m.role,
            content: m.content,
          })),
          model: selectedModel,
        }),
      });

      if (!response.ok) throw new Error(`API returned ${response.status}`);

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();

      if (!reader) throw new Error('No response body');

      while (true) {
  const { done, value } = await reader.read();
  if (done) break;

  // FIX: stream: true ensures the decoder handles multi-byte characters split between chunks
  const chunk = decoder.decode(value, { stream: true });

  setMessages((prev) => {
    // 1. Create a shallow copy of the previous state
    const updated = [...prev];
    const lastIndex = updated.length - 1;

    // 2. Target the specific assistant message being streamed
    if (lastIndex >= 0 && updated[lastIndex].role === 'assistant') {
      updated[lastIndex] = {
        ...updated[lastIndex],
        content: updated[lastIndex].content + chunk, // Use the targeted update
      };
    }
    return updated;
  });
}
    } catch (error) {
      console.error('[Chat Error]:', error);
      setMessages((prev) => {
        const updated = [...prev];
        const lastMessage = updated[updated.length - 1];
        if (lastMessage && lastMessage.role === 'assistant') {
          lastMessage.content = '⚠️ Connection failed. Please check your API key or model availability.';
        }
        return updated;
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-200px)] max-w-5xl mx-auto w-full px-4">
      {/* Header Section */}
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-3xl font-bold text-gray-100">AI Analyst</h1>
        <Select value={selectedModel} onValueChange={setSelectedModel} disabled={isLoading}>
          <SelectTrigger className="w-[240px] bg-gray-800 border-gray-600 text-gray-100">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="bg-gray-800 border-gray-600">
            {MODELS.map((model) => (
              <SelectItem key={model.id} value={model.id} className="text-gray-100 cursor-pointer">
                {model.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Chat Container */}
      <Card className="flex-1 flex flex-col bg-gray-800 border-gray-600 overflow-hidden shadow-2xl">
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {messages.length === 0 && (
            <div className="flex flex-col items-center justify-center h-full text-gray-500 space-y-2">
              <p className="text-xl font-medium">Market Analysis Ready</p>
              <p className="text-sm italic text-gray-600 italic">Ask about specific stocks, earnings, or market trends</p>
            </div>
          )}

          {messages.map((message) => (
            <div
              key={message.id}
              className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-5 py-3 shadow-sm ${
                  message.role === 'user'
                    ? 'bg-yellow-500 text-gray-900 font-medium'
                    : 'bg-gray-700 text-gray-100'
                }`}
              >
                {/* FIX: We wrap ReactMarkdown in a div with the 'prose' class. 
                   We do NOT pass className directly to ReactMarkdown.
                */}
                <div className="prose prose-invert max-w-none text-sm break-words leading-relaxed">
                  <ReactMarkdown 
                    remarkPlugins={[remarkGfm]}
                    components={{
                      a: ({ ...props }) => <a {...props} target="_blank" className="text-blue-400 underline hover:text-blue-300" />,
                      table: ({ ...props }) => (
                          <div className="overflow-x-auto my-4 border border-gray-600 rounded-lg">
                              <table {...props} className="border-collapse w-full text-left" />
                          </div>
                      ),
                      thead: ({ ...props }) => <thead {...props} className="bg-gray-800/50" />,
                      th: ({ ...props }) => <th {...props} className="border border-gray-600 p-2 font-bold" />,
                      td: ({ ...props }) => <td {...props} className="border border-gray-600 p-2" />,
                      code: ({ ...props }) => <code {...props} className="bg-black/30 rounded px-1.5 py-0.5 text-yellow-200 font-mono" />,
                      // Ensure lists look correct
                      ul: ({children}) => <ul className="list-disc ml-5 space-y-1 mb-2">{children}</ul>,
                      ol: ({children}) => <ol className="list-decimal ml-5 space-y-1 mb-2">{children}</ol>,
                    }}
                  >
                    {message.content}
                  </ReactMarkdown>
                </div>
              </div>
            </div>
          ))}
          <div ref={messagesEndRef} />
        </div>

        {/* Input Form */}
        <div className="border-t border-gray-600 p-4 bg-gray-900/20">
          <form onSubmit={handleSubmit} className="flex gap-3">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={isLoading ? "Analyzing..." : "Ask about AAPL, BTC, or market outlook..."}
              disabled={isLoading}
              className="flex-1 bg-gray-700 border-gray-600 text-gray-100 px-4 py-3 rounded-xl focus:outline-none focus:ring-2 focus:ring-yellow-500 placeholder:text-gray-500 disabled:opacity-50 transition-all"
            />
            <Button
              type="submit"
              disabled={!input.trim() || isLoading}
              className="bg-yellow-500 hover:bg-yellow-600 text-gray-900 font-bold px-8 rounded-xl h-[48px] transition-transform active:scale-95 shadow-lg"
            >
              {isLoading ? (
                 <div className="h-5 w-5 border-2 border-gray-900 border-t-transparent rounded-full animate-spin" />
              ) : (
                'Send'
              )}
            </Button>
          </form>
        </div>
      </Card>
    </div>
  );
}