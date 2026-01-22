'use client';

import React, { useState, useRef, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { getWatchlistItems } from '@/lib/actions/watchlist.actions';
import { getNews } from '@/lib/actions/finnhub.actions';
import { Spinner } from '@/components/ui/spinner';
import { TrendingUp, RefreshCw, Send, Newspaper, Eye } from 'lucide-react';

const MODELS = [
  { id: 'gemini-lite', name: 'Gemini 2.5 Lite', color: 'text-green-500' },
  { id: 'gemini-pro', name: 'Gemini 3 Flash', color: 'text-blue-500' },
  { id: 'groq', name: 'Llama 3.3 70B', color: 'text-orange-500' },
];

interface Message {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
}

interface WatchlistItem {
  symbol: string;
  company: string;
  priceFormatted: string;
  changeFormatted: string;
}

interface NewsArticle {
  headline: string;
  source: string;
  url?: string;
  summary?: string;
  datetime?: number;
  image?: string;
}

export default function AIAnalystPage() {
  const [input, setInput] = useState('');
  const [selectedModel, setSelectedModel] = useState(MODELS[0].id);
  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [watchlist, setWatchlist] = useState<WatchlistItem[]>([]);
  const [news, setNews] = useState<NewsArticle[]>([]);
  const [contextLoading, setContextLoading] = useState(true);
  const [useContext, setUseContext] = useState(true);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Load context data (watchlist and news)
  useEffect(() => {
    const loadContext = async () => {
      try {
        const [watchlistData, newsData] = await Promise.all([
          getWatchlistItems(),
          getNews([]).catch(() => [])
        ]);
        setWatchlist(watchlistData as WatchlistItem[]);
        setNews((newsData || []).slice(0, 5) as NewsArticle[]);
      } catch (err) {
        console.error('[v0] Error loading context:', err);
      } finally {
        setContextLoading(false);
      }
    };
    loadContext();
  }, []);

  // Auto-scroll to bottom on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Focus input on page load
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const handleSend = async () => {
    if (!input.trim() || isLoading) return;

    const userMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: input.trim(),
    };

    setMessages(prev => [...prev, userMessage]);
    setInput('');
    setIsLoading(true);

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
          includeContext: useContext,
        }),
      });

      if (!response.ok) throw new Error('Failed to fetch response');

      const assistantMessage: Message = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: '',
      };

      setMessages(prev => [...prev, assistantMessage]);

      const reader = response.body?.getReader();
      if (!reader) throw new Error('No response body');

      const decoder = new TextDecoder();
      let fullContent = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        fullContent += chunk;

        setMessages(prev => {
          const updated = [...prev];
          if (updated[updated.length - 1].role === 'assistant') {
            updated[updated.length - 1].content = fullContent;
          }
          return updated;
        });
      }
    } catch (err) {
      console.error('[v0] Error:', err);
      setMessages(prev => [...prev.slice(0, -1)]);
    } finally {
      setIsLoading(false);
      inputRef.current?.focus();
    }
  };

  const handleRegenerate = async () => {
    if (messages.length === 0 || isLoading) return;
    
    // Remove last assistant message if exists
    const lastMessageIsAssistant = messages[messages.length - 1].role === 'assistant';
    const messagesToKeep = lastMessageIsAssistant ? messages.slice(0, -1) : messages;
    
    setMessages(messagesToKeep);
    
    // Re-trigger send with the last user message
    if (messagesToKeep.length > 0) {
      const lastUserMessage = messagesToKeep[messagesToKeep.length - 1];
      if (lastUserMessage.role === 'user') {
        setIsLoading(true);
        try {
          const response = await fetch('/api/ai-analyst', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              messages: messagesToKeep.map(m => ({
                role: m.role,
                content: m.content,
              })),
              model: selectedModel,
              includeContext: useContext,
            }),
          });

          if (!response.ok) throw new Error('Failed to fetch response');

          const assistantMessage: Message = {
            id: (Date.now() + 1).toString(),
            role: 'assistant',
            content: '',
          };

          setMessages(prev => [...prev, assistantMessage]);

          const reader = response.body?.getReader();
          if (!reader) throw new Error('No response body');

          const decoder = new TextDecoder();
          let fullContent = '';

          while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            const chunk = decoder.decode(value, { stream: true });
            fullContent += chunk;

            setMessages(prev => {
              const updated = [...prev];
              if (updated[updated.length - 1].role === 'assistant') {
                updated[updated.length - 1].content = fullContent;
              }
              return updated;
            });
          }
        } catch (err) {
          console.error('[v0] Regenerate error:', err);
        } finally {
          setIsLoading(false);
        }
      }
    }
  };

  return (
    <div className="h-screen flex flex-col bg-gray-900 text-gray-100">
      {/* Header */}
      <div className="border-b border-gray-700 bg-gray-800/50 px-6 py-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-yellow-500/10 rounded-lg">
              <TrendingUp className="w-5 h-5 text-yellow-500" />
            </div>
            <div>
              <h1 className="text-lg font-semibold text-gray-100">Market Analyst</h1>
              <p className="text-xs text-gray-500">AI-powered stock insights</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-2 text-xs text-gray-400 cursor-pointer hover:text-gray-300 transition px-3 py-2 rounded hover:bg-gray-700/50">
              <input
                type="checkbox"
                checked={useContext}
                onChange={(e) => setUseContext(e.target.checked)}
                disabled={isLoading}
                className="w-4 h-4 rounded border-gray-600 bg-gray-700 cursor-pointer"
              />
              <span>Use context</span>
            </label>
            <Select value={selectedModel} onValueChange={setSelectedModel} disabled={isLoading}>
              <SelectTrigger className="w-[180px] bg-gray-700 border-gray-600 text-gray-100 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="bg-gray-800 border-gray-600">
                {MODELS.map((model) => (
                  <SelectItem key={model.id} value={model.id} className="text-gray-100 cursor-pointer text-xs">
                    {model.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex overflow-hidden">
        {/* Chat Area */}
        <div className="flex-1 flex flex-col">
          {/* Messages */}
          <div className="flex-1 overflow-y-auto px-6 py-6 space-y-4 max-w-4xl mx-auto w-full">
            {messages.length === 0 && (
              <div className="h-full flex items-center justify-center">
                <div className="text-center space-y-4">
                  <div className="inline-block p-4 bg-gray-800 rounded-lg">
                    <TrendingUp className="w-12 h-12 text-yellow-500 mx-auto" />
                  </div>
                  <div>
                    <p className="text-lg font-medium text-gray-200">Start analyzing markets</p>
                    <p className="text-sm text-gray-500 mt-1">Ask about stocks, trends, or your watchlist for AI-powered insights</p>
                  </div>
                </div>
              </div>
            )}

            {messages.map((message) => (
              <div
                key={message.id}
                className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-2xl rounded-lg px-4 py-3 ${
                    message.role === 'user'
                      ? 'bg-yellow-500 text-gray-900 font-medium'
                      : 'bg-gray-800 text-gray-100 border border-gray-700'
                  }`}
                >
                  <div className="prose prose-invert max-w-none text-sm break-words">
                    <ReactMarkdown 
                      remarkPlugins={[remarkGfm]}
                      components={{
                        a: ({ ...props }) => <a {...props} target="_blank" className="text-blue-400 hover:text-blue-300 transition underline" />,
                        table: ({ ...props }) => (
                          <div className="overflow-x-auto my-2 border border-gray-700 rounded">
                            <table {...props} className="border-collapse w-full text-left text-xs" />
                          </div>
                        ),
                        thead: ({ ...props }) => <thead {...props} className="bg-gray-900/50" />,
                        th: ({ ...props }) => <th {...props} className="border border-gray-700 p-2 font-bold text-yellow-400" />,
                        td: ({ ...props }) => <td {...props} className="border border-gray-700 p-2" />,
                        code: ({ ...props }) => <code {...props} className="bg-gray-900/50 rounded px-1.5 py-0.5 text-yellow-300 font-mono text-xs" />,
                        ul: ({children}) => <ul className="list-disc ml-4 space-y-1 my-2">{children}</ul>,
                        ol: ({children}) => <ol className="list-decimal ml-4 space-y-1 my-2">{children}</ol>,
                      }}
                    >
                      {message.content}
                    </ReactMarkdown>
                  </div>
                </div>
              </div>
            ))}

            {isLoading && (
              <div className="flex justify-start">
                <div className="bg-gray-800 border border-gray-700 rounded-lg px-4 py-3 flex items-center gap-2">
                  <Spinner className="w-4 h-4 text-yellow-500" />
                  <span className="text-sm text-gray-400">Analyzing...</span>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Input Area */}
          <div className="border-t border-gray-700 bg-gray-800/50 px-6 py-4">
            <div className="max-w-4xl mx-auto space-y-3">
              {messages.length > 0 && !isLoading && (
                <div className="flex gap-2">
                  <Button
                    onClick={handleRegenerate}
                    disabled={isLoading}
                    variant="outline"
                    size="sm"
                    className="gap-2 text-xs bg-gray-700 border-gray-600 text-gray-300 hover:bg-gray-600 hover:text-gray-100"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Regenerate
                  </Button>
                </div>
              )}
              <div className="flex gap-2">
                <input
                  ref={inputRef}
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && handleSend()}
                  placeholder="Ask about markets, stocks, or your portfolio..."
                  disabled={isLoading}
                  className="flex-1 bg-gray-700 border border-gray-600 rounded-lg px-4 py-3 text-sm text-gray-100 placeholder-gray-500 focus:outline-none focus:border-yellow-500 focus:ring-1 focus:ring-yellow-500/50 transition disabled:opacity-50"
                />
                <Button
                  onClick={handleSend}
                  disabled={!input.trim() || isLoading}
                  className="bg-yellow-500 hover:bg-yellow-600 text-gray-900 font-semibold rounded-lg px-6 gap-2"
                >
                  <Send className="w-4 h-4" />
                  <span className="hidden sm:inline">Send</span>
                </Button>
              </div>
            </div>
          </div>
        </div>

        {/* Sidebar - Context Panel */}
        <div className="w-80 border-l border-gray-700 bg-gray-800/50 flex flex-col overflow-hidden">
          <div className="border-b border-gray-700 px-4 py-3">
            <h2 className="text-sm font-semibold text-gray-200">Market Context</h2>
          </div>
          
          {contextLoading ? (
            <div className="flex-1 flex items-center justify-center">
              <Spinner className="w-5 h-5 text-yellow-500" />
            </div>
          ) : (
            <Tabs defaultValue="watchlist" className="flex-1 flex flex-col overflow-hidden">
              <TabsList className="w-full bg-gray-700/50 border-b border-gray-700 rounded-none h-10">
                <TabsTrigger value="watchlist" className="text-xs">
                  <Eye className="w-3 h-3 mr-1" />
                  Watchlist
                </TabsTrigger>
                <TabsTrigger value="news" className="text-xs">
                  <Newspaper className="w-3 h-3 mr-1" />
                  News
                </TabsTrigger>
              </TabsList>

              <TabsContent value="watchlist" className="flex-1 overflow-y-auto p-3 space-y-2">
                {watchlist.length === 0 ? (
                  <div className="flex items-center justify-center h-full text-xs text-gray-500">
                    <span>No watchlist items</span>
                  </div>
                ) : (
                  watchlist.map((item) => (
                    <div
                      key={item.symbol}
                      className="bg-gray-700/30 rounded px-3 py-2 border border-gray-700/50 hover:border-gray-600/50 transition"
                    >
                      <div className="flex items-start justify-between">
                        <div>
                          <p className="text-xs font-semibold text-yellow-400">{item.symbol}</p>
                          <p className="text-xs text-gray-500">{item.company}</p>
                        </div>
                        <div className="text-right">
                          <p className="text-xs font-semibold text-gray-200">{item.priceFormatted}</p>
                          <p className={`text-xs font-medium ${item.changeFormatted.includes('-') ? 'text-red-400' : 'text-green-400'}`}>
                            {item.changeFormatted}
                          </p>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </TabsContent>

              <TabsContent value="news" className="flex-1 overflow-y-auto p-3 space-y-2">
                {news.length === 0 ? (
                  <div className="flex items-center justify-center h-full text-xs text-gray-500">
                    <span>No recent news</span>
                  </div>
                ) : (
                  news.map((article, idx) => (
                    <a
                      key={idx}
                      href={article.url || '#'}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block bg-gray-700/30 rounded px-3 py-2 border border-gray-700/50 hover:border-yellow-500/50 hover:bg-gray-700/50 transition group"
                    >
                      <p className="text-xs font-semibold text-gray-200 group-hover:text-yellow-400 transition line-clamp-2">
                        {article.headline}
                      </p>
                      <p className="text-xs text-gray-500 mt-1">{article.source}</p>
                    </a>
                  ))
                )}
              </TabsContent>
            </Tabs>
          )}
        </div>
      </div>
    </div>
  );
}
