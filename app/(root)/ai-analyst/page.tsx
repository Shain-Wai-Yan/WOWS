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
  { id: 'groq', name: 'Gpt Oss 120b', color: 'text-orange-500' },
];

interface Message {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  thought?: string;
  isStreaming?: boolean;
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
const ThoughtBlock = ({ content, isStreaming }: { content: string; isStreaming?: boolean }) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isStreaming && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [content, isStreaming]);

  const allLines = content.split('\n').filter(line => line.trim());
  const hasMoreLines = allLines.length > 3;
  
  return (
    <div className="mb-6 rounded-xl border border-gray-700/40 bg-gradient-to-br from-gray-900/50 via-gray-900/40 to-gray-900/50 backdrop-blur-sm overflow-hidden shadow-lg hover:border-gray-700/60 transition-all duration-500">
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-gray-700/30 bg-gradient-to-r from-gray-900/60 to-transparent">
        <div className="flex items-center gap-3">
          <div className={`w-2 h-2 rounded-full transition-all duration-300 ${isStreaming ? 'bg-yellow-500 animate-pulse shadow-lg shadow-yellow-500/50' : 'bg-gray-600'}`} />
          <div className="flex flex-col gap-0.5">
            <span className="text-xs font-bold uppercase tracking-widest text-gray-300">Thinking</span>
            {isStreaming && <span className="text-[10px] text-yellow-500/70 font-medium">Streaming reasoning...</span>}
          </div>
        </div>
        {hasMoreLines && (
          <button 
            onClick={() => setIsExpanded(!isExpanded)}
            className="px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-gray-500 hover:text-yellow-500 bg-gray-800/50 hover:bg-gray-800 border border-gray-700/50 rounded-lg transition-all duration-200"
          >
            {isExpanded ? '[ Collapse ]' : '[ Expand ]'}
          </button>
        )}
      </div>
      
      {/* Content Container */}
      <div 
        ref={scrollRef}
        className={`relative px-5 py-4 transition-all duration-500 scroll-smooth ${
          isExpanded ? 'max-h-96 overflow-y-auto' : 'max-h-24 overflow-hidden'
        }`}
      >
        {/* Fade mask only when collapsed */}
        {!isExpanded && hasMoreLines && (
          <div className="absolute inset-x-0 top-0 h-6 bg-gradient-to-b from-gray-900/50 to-transparent pointer-events-none z-20" />
        )}
        
        <div className="text-sm text-gray-400/70 leading-relaxed font-mono whitespace-pre-wrap break-words thought-stream">
          {content}
          {isStreaming && <span className="inline-block w-1.5 h-4 ml-1 bg-yellow-500/60 rounded-sm thinking-cursor" />}
        </div>
      </div>
      
      {/* Footer - only show when there are more lines */}
      {hasMoreLines && (
        <div className="px-5 py-3 border-t border-gray-700/30 bg-gray-900/30 flex items-center justify-between">
          {!isExpanded ? (
            <div className="text-[11px] text-gray-500 flex items-center gap-2">
              <span className={`transition-all ${isStreaming ? 'animate-pulse text-yellow-500/70' : 'text-gray-600'}`}>●</span>
              <span className={isStreaming ? 'text-yellow-500/70 font-medium' : 'text-gray-500'}>
                {isStreaming ? `${allLines.length} lines streaming` : 'Expand to view full reasoning'}
              </span>
            </div>
          ) : (
            <>
              <div className="text-[11px] text-gray-500">
                {allLines.length} lines of reasoning
              </div>
              <button 
                onClick={() => setIsExpanded(false)}
                className="px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-gray-500 hover:text-yellow-500 bg-gray-800/50 hover:bg-gray-800 border border-gray-700/50 rounded-lg transition-all duration-200"
              >
                [ Collapse ]
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
};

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
        setNews((newsData || []).slice(0, 8) as NewsArticle[]);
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
        thought: '',
        isStreaming: true,
      };

      setMessages(prev => [...prev, assistantMessage]);

      const reader = response.body?.getReader();
      if (!reader) throw new Error('No response body');

      const decoder = new TextDecoder();
      let fullContent = '';
      let fullThought = '';
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        buffer += chunk;

        // Parse [THOUGHT]...[/THOUGHT] tags from buffer
        while (true) {
          const thoughtStart = buffer.indexOf('[THOUGHT]');
          if (thoughtStart === -1) break;

          const thoughtEnd = buffer.indexOf('[/THOUGHT]');
          if (thoughtEnd === -1) {
            // Incomplete thought block, wait for more data
            break;
          }

          const thought = buffer.substring(thoughtStart + 9, thoughtEnd);
          fullThought += thought;
          buffer = buffer.substring(thoughtEnd + 10);
        }

        // Remaining buffer is content
        fullContent += buffer;
        buffer = '';

        setMessages(prev => {
          const updated = [...prev];
          if (updated[updated.length - 1].role === 'assistant') {
            updated[updated.length - 1].content = fullContent;
            updated[updated.length - 1].thought = fullThought;
            updated[updated.length - 1].isStreaming = true;
          }
          return updated;
        });
      }

      // Mark streaming as complete
      setMessages(prev => {
        const updated = [...prev];
        if (updated[updated.length - 1].role === 'assistant') {
          updated[updated.length - 1].isStreaming = false;
        }
        return updated;
      });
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
            thought: '',
            isStreaming: true,
          };

          setMessages(prev => [...prev, assistantMessage]);

          const reader = response.body?.getReader();
          if (!reader) throw new Error('No response body');

          const decoder = new TextDecoder();
          let fullContent = '';
          let fullThought = '';
          let buffer = '';

          while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            const chunk = decoder.decode(value, { stream: true });
            buffer += chunk;

            // Parse [THOUGHT]...[/THOUGHT] tags from buffer
            while (true) {
              const thoughtStart = buffer.indexOf('[THOUGHT]');
              if (thoughtStart === -1) break;

              const thoughtEnd = buffer.indexOf('[/THOUGHT]');
              if (thoughtEnd === -1) {
                // Incomplete thought block, wait for more data
                break;
              }

              const thought = buffer.substring(thoughtStart + 9, thoughtEnd);
              fullThought += thought;
              buffer = buffer.substring(thoughtEnd + 10);
            }

            // Remaining buffer is content
            fullContent += buffer;
            buffer = '';

            setMessages(prev => {
              const updated = [...prev];
              if (updated[updated.length - 1].role === 'assistant') {
                updated[updated.length - 1].content = fullContent;
                updated[updated.length - 1].thought = fullThought;
                updated[updated.length - 1].isStreaming = true;
              }
              return updated;
            });
          }

          // Mark streaming as complete
          setMessages(prev => {
            const updated = [...prev];
            if (updated[updated.length - 1].role === 'assistant') {
              updated[updated.length - 1].isStreaming = false;
            }
            return updated;
          });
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

            {messages.map((message) => {
  // Use message.thought if it exists, otherwise parse from content
  const thoughtContent = message.thought || 
    (() => {
      const match = message.content.match(/\[THOUGHT\]([\s\S]*?)(\[\/THOUGHT\]|$)/);
      return match ? match[1] : null;
    })();
  
  const mainContent = message.content.replace(/\[THOUGHT\][\s\S]*?(\[\/THOUGHT\]|$)/g, '').trim();

  return (
    <div key={message.id} className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
      <div className={`max-w-2xl rounded-lg px-4 py-3 ${
        message.role === 'user' ? 'bg-yellow-500 text-gray-900 font-medium' : 'bg-gray-800 text-gray-100 border border-gray-700'
      }`}>
        
        {/* Render Thought Block if it exists */}
        {message.role === 'assistant' && thoughtContent && (
          <ThoughtBlock content={thoughtContent} isStreaming={message.isStreaming} />
        )}

        {/* Render Main Content */}
        <div className="prose prose-invert max-w-none text-sm break-words leading-relaxed">
          <ReactMarkdown 
  remarkPlugins={[remarkGfm]}
  components={{
    p: ({children}) => <p className="text-white leading-7 mb-3">{children}</p>,
    a: ({ ...props }) => <a {...props} target="_blank" className="text-blue-400 hover:text-blue-300 transition underline" />,
    strong: ({children}) => <strong className="font-bold text-white">{children}</strong>,
    em: ({children}) => <em className="italic text-gray-200">{children}</em>,
    h1: ({children}) => <h1 className="text-xl font-bold text-white mt-4 mb-2">{children}</h1>,
    h2: ({children}) => <h2 className="text-lg font-bold text-white mt-3 mb-2">{children}</h2>,
    h3: ({children}) => <h3 className="text-base font-bold text-white mt-2 mb-1">{children}</h3>,
    table: ({ ...props }) => (
      <div className="overflow-x-auto my-3 border border-gray-700 rounded-lg">
        <table {...props} className="border-collapse w-full text-left text-xs" />
      </div>
    ),
    thead: ({ ...props }) => <thead {...props} className="bg-gray-900/80 border-b border-gray-700" />,
    th: ({ ...props }) => <th {...props} className="border border-gray-700 px-3 py-2 font-bold text-yellow-400" />,
    td: ({ ...props }) => <td {...props} className="border border-gray-700 px-3 py-2 text-gray-200" />,
    code: ({children, ...props}) => <code {...props} className="bg-gray-900/70 rounded px-2 py-1 text-yellow-300 font-mono text-xs">{children}</code>,
    ul: ({children}) => <ul className="list-disc ml-5 space-y-2 my-2 text-white">{children}</ul>,
    ol: ({children}) => <ol className="list-decimal ml-5 space-y-2 my-2 text-white">{children}</ol>,
    li: ({children}) => <li className="text-white">{children}</li>,
    br: () => <br />,
    blockquote: ({children}) => <blockquote className="border-l-4 border-yellow-500/50 pl-4 py-2 my-3 italic text-gray-300 bg-gray-900/30 rounded">{children}</blockquote>,
  }}
>
  {mainContent || (message.isStreaming ? 'Generating response...' : '')}
</ReactMarkdown>
        </div>
      </div>
    </div>
  );
})}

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
