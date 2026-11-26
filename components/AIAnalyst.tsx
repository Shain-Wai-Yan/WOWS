'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { getWatchlistItems } from '@/lib/actions/watchlist.actions';
import {
  listConversations,
  loadConversation,
  saveConversation,
  deleteConversation,
  type ConversationSummary,
} from '@/lib/actions/conversations.actions';
import { resolveContextPlan, type AnalystContextMode } from '@/lib/ai-analyst/context-intent';
import { Spinner } from '@/components/ui/spinner';
import MarketPanelFeedback from '@/components/market/MarketPanelFeedback';
import { toast } from 'sonner';
import SchemaMark from '@/components/SchemaMark';
import MarketNewsReaderModal from '@/components/MarketNewsReaderModal';
import type { NewsArticleItem } from '@/components/NewsSection';
import {
  RefreshCw, Send, Newspaper, Eye,
  PanelRightOpen, PanelRightClose, X, Copy, Check,
  ChevronDown, ChevronUp,
  MessageSquare, Plus, Trash2, ArrowDown, Bot, CircleStop,
  Sparkles, Zap, TrendingUp, TrendingDown,
} from 'lucide-react';

// ─────────────────────────────────────────
// Constants
// ─────────────────────────────────────────
const MODELS = [
  { id: 'gemini-3.5-flash-lite', name: 'Gemini 3.5 Flash Lite', color: 'text-blue-400', badgeBg: 'border-blue-500/30 bg-blue-500/10' },
  { id: 'gemini-3.1-flash-lite', name: 'Gemini 3.1 Flash Lite', color: 'text-teal-400', badgeBg: 'border-teal-500/30 bg-teal-500/10' },
  { id: 'groq',                  name: 'GPT OSS 120B',          color: 'text-orange-400', badgeBg: 'border-orange-500/30 bg-orange-500/10' },
];

const STICK_TO_BOTTOM_PX = 80;

const PROMPT_CHIPS = [
  "Deep dive today's top market news",
  "What's Bitcoin doing today?",
  "Analyze my watchlist",
  "Top gaining stocks this week?",
  "Gold vs USD outlook",
  "Explain P/E ratio",
];

function formatTimeAgo(timestamp?: number): string {
  if (!timestamp) return 'Recent';
  const diffSec = Math.floor(Date.now() / 1000 - timestamp);
  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  return `${diffDays}d ago`;
}

function formatCategory(cat?: string): string {
  if (!cat) return 'Market';
  switch (cat.toUpperCase()) {
    case 'MONETARY_POLICY': return 'Policy';
    case 'MACRO_ECONOMY':
    case 'MACRO': return 'Macro';
    case 'EARNINGS': return 'Earnings';
    case 'ENERGY_COMMODITIES': return 'Commodities';
    case 'REGULATORY':
    case 'REGULATORY_LEGAL': return 'Regulatory';
    case 'MARKET_ACTION': return 'Markets';
    case 'CRYPTO_MARKETS':
    case 'CRYPTO': return 'Crypto';
    default: return cat.replace(/_/g, ' ');
  }
}

const CONTEXT_MODE_LABELS: Record<AnalystContextMode, string> = {
  auto: 'Auto',
  on: 'On',
  off: 'Off',
};

const THOUGHT_START = '[THOUGHT]';
const THOUGHT_END = '[/THOUGHT]';

/** Consume a possibly partial marker without losing tokens between chunks. */
function consumeStreamBuffer(
  buffer: string,
  mode: 'content' | 'thought',
  flush = false,
): { buffer: string; mode: 'content' | 'thought'; content: string; thought: string } {
  let remaining = buffer;
  let currentMode = mode;
  let content = '';
  let thought = '';

  while (remaining.length > 0) {
    const marker = currentMode === 'content' ? THOUGHT_START : THOUGHT_END;
    const markerIndex = remaining.indexOf(marker);

    if (markerIndex !== -1) {
      const text = remaining.slice(0, markerIndex);
      if (currentMode === 'content') content += text;
      else thought += text;
      remaining = remaining.slice(markerIndex + marker.length);
      currentMode = currentMode === 'content' ? 'thought' : 'content';
      continue;
    }

    if (flush) {
      if (currentMode === 'content') content += remaining;
      else thought += remaining;
      remaining = '';
      break;
    }

    const markerPrefixLength = Math.max(
      0,
      ...Array.from({ length: marker.length - 1 }, (_, i) => i + 1)
        .filter((length) => remaining.endsWith(marker.slice(0, length))),
    );
    const safeLength = remaining.length - markerPrefixLength;
    if (safeLength > 0) {
      if (currentMode === 'content') content += remaining.slice(0, safeLength);
      else thought += remaining.slice(0, safeLength);
      remaining = remaining.slice(safeLength);
    }
    break;
  }

  return { buffer: remaining, mode: currentMode, content, thought };
}

// ─────────────────────────────────────────
// Types
// ─────────────────────────────────────────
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

type NewsArticle = NewsArticleItem;

// ─────────────────────────────────────────
// ThoughtBlock
// ─────────────────────────────────────────
const ThoughtBlock = ({ content, isStreaming }: { content: string; isStreaming?: boolean }) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isStreaming && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [content, isStreaming]);

  const allLines = content.split('\n').filter(l => l.trim());
  const hasMore  = allLines.length > 3;

  return (
    <div className="mb-4 rounded-xl border border-[var(--neu-rim)]/50 bg-[var(--neu-surface-raised)]/60 overflow-hidden shadow-2xs">
      <div className="flex items-center justify-between px-3.5 py-2 border-b border-[var(--neu-rim-dark)]/20">
        <div className="flex items-center gap-2">
          <span className={`w-2 h-2 rounded-full ${isStreaming ? 'bg-amber-400 animate-pulse' : 'bg-text-muted/60'}`} />
          <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-text-muted">Reasoning & Telemetry</span>
          {isStreaming && <span className="text-[10px] font-mono text-amber-500">streaming…</span>}
        </div>
        {hasMore && (
          <button
            onClick={() => setIsExpanded(v => !v)}
            className="flex items-center gap-1 text-[10px] font-mono text-text-muted hover:text-amber-500 transition cursor-pointer"
          >
            {isExpanded ? <><ChevronUp className="w-3 h-3" />Collapse</> : <><ChevronDown className="w-3 h-3" />Expand</>}
          </button>
        )}
      </div>

      <div
        ref={scrollRef}
        className={`px-3.5 py-2.5 transition-all duration-300 ${isExpanded ? 'max-h-72 overflow-y-auto' : 'max-h-20 overflow-hidden'}`}
      >
        <p className="text-xs text-text-muted font-mono whitespace-pre-wrap break-words leading-relaxed">
          {content}
          {isStreaming && <span className="inline-block w-1 h-3.5 ml-1 bg-amber-400 rounded-sm animate-pulse" />}
        </p>
      </div>

      {hasMore && !isExpanded && (
        <div className="h-6 bg-gradient-to-t from-[var(--neu-surface-raised)]/90 to-transparent -mt-6 pointer-events-none" />
      )}
    </div>
  );
};

// ─────────────────────────────────────────
// CopyButton
// ─────────────────────────────────────────
const CopyButton = ({ text }: { text: string }) => {
  const [copied, setCopied] = useState(false);
  const handleCopy = () => {
    void navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <button
      onClick={handleCopy}
      className="rounded-lg p-1.5 text-text-muted hover:text-amber-500 hover:bg-[var(--neu-surface-raised)] transition opacity-0 group-hover:opacity-100 cursor-pointer"
      aria-label="Copy message"
      title="Copy message"
    >
      {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
    </button>
  );
};

// ─────────────────────────────────────────
// Markdown components
// ─────────────────────────────────────────
const MD_COMPONENTS: Components = {
  p:          ({ children }) => <p className="text-text-primary leading-relaxed mb-3">{children}</p>,
  a:          ({ children, ...p }) => <a {...p} target="_blank" rel="noopener noreferrer" className="text-amber-500 hover:underline font-semibold transition">{children}</a>,
  strong:     ({ children }) => <strong className="font-bold text-text-primary">{children}</strong>,
  em:         ({ children }) => <em className="italic text-text-secondary">{children}</em>,
  h1:         ({ children }) => <h1 className="text-lg sm:text-xl font-bold text-text-primary mt-4 mb-2">{children}</h1>,
  h2:         ({ children }) => <h2 className="text-base sm:text-lg font-bold text-text-primary mt-3 mb-2">{children}</h2>,
  h3:         ({ children }) => <h3 className="text-sm sm:text-base font-bold text-text-primary mt-2 mb-1">{children}</h3>,
  table:      ({ children, ...p }) => <div className="overflow-x-auto my-3 rounded-xl border border-[var(--neu-rim)]"><table {...p} className="border-collapse w-full text-left text-xs">{children}</table></div>,
  thead:      ({ children, ...p }) => <thead {...p} className="bg-[var(--neu-surface-raised)] border-b border-[var(--neu-rim-dark)]/25 text-text-muted">{children}</thead>,
  th:         ({ children, ...p }) => <th {...p} className="px-3 py-2 font-bold font-mono text-[11px] uppercase tracking-wider">{children}</th>,
  td:         ({ children, ...p }) => <td {...p} className="border-t border-[var(--neu-rim-dark)]/20 px-3 py-2 text-text-secondary font-mono">{children}</td>,
  code:       ({ children, ...p }) => <code {...p} className="bg-[var(--neu-surface-raised)] border border-[var(--neu-rim)] rounded px-1.5 py-0.5 text-amber-500 font-mono text-xs">{children}</code>,
  ul:         ({ children }) => <ul className="list-disc ml-5 space-y-1.5 my-2 text-text-primary">{children}</ul>,
  ol:         ({ children }) => <ol className="list-decimal ml-5 space-y-1.5 my-2 text-text-primary">{children}</ol>,
  li:         ({ children }) => <li className="text-text-primary">{children}</li>,
  blockquote: ({ children }) => <blockquote className="border-l-4 border-amber-500/70 pl-4 py-2 my-3 italic text-text-muted bg-[var(--neu-surface-raised)]/40 rounded-r-xl">{children}</blockquote>,
};

const USER_MD_COMPONENTS: Components = {
  ...MD_COMPONENTS,
  p:      ({ children }) => <p className="mb-0 text-stone-950 font-medium leading-relaxed">{children}</p>,
  strong: ({ children }) => <strong className="font-bold text-stone-950">{children}</strong>,
  em:     ({ children }) => <em className="italic text-stone-900">{children}</em>,
  li:     ({ children }) => <li className="text-stone-950">{children}</li>,
  ul:     ({ children }) => <ul className="my-1 ml-5 list-disc space-y-1 text-stone-950">{children}</ul>,
  ol:     ({ children }) => <ol className="my-1 ml-5 list-decimal space-y-1 text-stone-950">{children}</ol>,
};

// ─────────────────────────────────────────
// Main AIAnalyst Component
// ─────────────────────────────────────────
interface AIAnalystProps {
  chatOnly?: boolean;
  onClose?: () => void;
  activeSymbol?: string;
}

const AIAnalyst = ({ chatOnly = false, onClose, activeSymbol }: AIAnalystProps = {}) => {
  const [input,          setInput         ] = useState('');
  const [selectedModel,  setSelectedModel ] = useState(MODELS[0].id);
  const [messages,       setMessages      ] = useState<Message[]>([]);
  const [isLoading,      setIsLoading     ] = useState(false);
  const [responseFailed, setResponseFailed] = useState(false);
  const [watchlist,      setWatchlist     ] = useState<WatchlistItem[]>([]);
  const [news,           setNews          ] = useState<NewsArticleItem[]>([]);
  const [selectedNewsIndex, setSelectedNewsIndex] = useState<number | null>(null);
  const [contextLoading, setContextLoading] = useState(true);
  const [contextMode,    setContextMode   ] = useState<AnalystContextMode>('auto');
  const [analysisStatus, setAnalysisStatus] = useState<'idle' | 'preparing-context' | 'analyzing' | 'writing'>('idle');
  const [sidebarOpen,    setSidebarOpen   ] = useState(false);
  const [conversations,  setConversations ] = useState<ConversationSummary[]>([]);
  const [activeId,       setActiveId      ] = useState<string | null>(null);
  const [showScrollToLatest, setShowScrollToLatest] = useState(false);

  const scrollPaneRef  = useRef<HTMLDivElement>(null);
  const inputRef       = useRef<HTMLTextAreaElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const stickToBottomRef = useRef(true);
  const activeIdRef    = useRef<string | null>(null);

  // ── Load context data ──
  useEffect(() => {
    const loadContext = async () => {
      try {
        const fetchClientNews = async (): Promise<NewsArticleItem[]> => {
          try {
            const res = await fetch('/api/news?limit=30');
            if (!res.ok) return [];
            const data = await res.json();
            return (data.articles || []) as NewsArticleItem[];
          } catch {
            return [];
          }
        };

        const [wl, nd, convos] = await Promise.all([
          getWatchlistItems(),
          fetchClientNews(),
          listConversations().catch(() => [] as ConversationSummary[]),
        ]);
        setWatchlist(wl as WatchlistItem[]);
        setNews((nd || []) as NewsArticle[]);
        setConversations(convos);
      } catch (e) {
        console.error(e);
      } finally {
        setContextLoading(false);
      }
    };
    loadContext();
  }, []);

  useEffect(() => {
    const pane = scrollPaneRef.current;
    if (!pane || !stickToBottomRef.current) return;
    pane.scrollTop = pane.scrollHeight;
    setShowScrollToLatest(false);
  }, [messages]);

  useEffect(() => { inputRef.current?.focus(); }, []);
  useEffect(() => () => abortControllerRef.current?.abort(), []);

  const handleTranscriptScroll = () => {
    const pane = scrollPaneRef.current;
    if (!pane) return;
    const distanceFromBottom = pane.scrollHeight - pane.scrollTop - pane.clientHeight;
    const isFollowing = distanceFromBottom <= STICK_TO_BOTTOM_PX;
    stickToBottomRef.current = isFollowing;
    setShowScrollToLatest(!isFollowing);
  };

  const handleJumpToLatest = () => {
    const pane = scrollPaneRef.current;
    if (!pane) return;
    stickToBottomRef.current = true;
    pane.scrollTo({ top: pane.scrollHeight, behavior: 'smooth' });
    setShowScrollToLatest(false);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInput(e.target.value);
    e.target.style.height = 'auto';
    e.target.style.height = Math.min(e.target.scrollHeight, 140) + 'px';
  };

  // ── Stream helper ──
  const streamResponse = useCallback(async (msgs: Message[]) => {
    const latestQuestion = [...msgs].reverse().find(message => message.role === 'user')?.content || '';
    const contextPlan = resolveContextPlan(latestQuestion, contextMode);
    const contextRequired = contextPlan.scope !== 'none';
    setAnalysisStatus(contextRequired ? 'preparing-context' : 'analyzing');

    const controller = new AbortController();
    abortControllerRef.current = controller;
    let response: Response;
    try {
      response = await fetch('/api/ai-analyst', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          messages: msgs.map(m => ({ role: m.role, content: m.content })),
          model: selectedModel,
          contextMode,
        }),
      });
    } catch (error) {
      if (abortControllerRef.current === controller) abortControllerRef.current = null;
      throw error;
    }
    if (!response.ok) {
      if (abortControllerRef.current === controller) abortControllerRef.current = null;
      if (response.status === 401) {
        toast.error('Your session has expired. Sign in again to keep chatting.');
      } else {
        const details = await response.json().catch(() => null) as { error?: string; retryAfterSeconds?: number } | null;
        toast.error(details?.error || 'Schema is unavailable right now. Please try again.');
      }
      throw new Error(`API error ${response.status}`);
    }

    setAnalysisStatus('analyzing');

    const reader = response.body?.getReader();
    if (!reader) {
      if (abortControllerRef.current === controller) abortControllerRef.current = null;
      throw new Error('No stream');
    }

    const assistantMsg: Message = {
      id: Date.now().toString(),
      role: 'assistant',
      content: '',
      thought: '',
      isStreaming: true,
    };
    setMessages(prev => [...prev, assistantMsg]);

    const decoder = new TextDecoder();
    let fullContent = '', fullThought = '', buffer = '';
    let streamMode: 'content' | 'thought' = 'content';
    let hasWrittenResponse = false;
    let stopped = false;
    let failed = false;

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const consumed = consumeStreamBuffer(buffer, streamMode);
        buffer = consumed.buffer;
        streamMode = consumed.mode;
        fullContent += consumed.content;
        fullThought += consumed.thought;

        if (!hasWrittenResponse && fullContent.trim()) {
          hasWrittenResponse = true;
          setAnalysisStatus('writing');
        }

        setMessages(prev => {
          const last = prev[prev.length - 1];
          if (last?.id !== assistantMsg.id || last.role !== 'assistant') return prev;
          return [
            ...prev.slice(0, -1),
            {
              ...last,
              content: fullContent,
              thought: fullThought,
              isStreaming: true,
            },
          ];
        });
      }
    } catch (err) {
      if ((err as Error).name === 'AbortError') {
        stopped = true;
      } else {
        failed = true;
        throw err;
      }
    } finally {
      reader.releaseLock();
      buffer += decoder.decode();
      if (buffer.length > 0) {
        const finalFlush = consumeStreamBuffer(buffer, streamMode, true);
        fullContent += finalFlush.content;
        fullThought += finalFlush.thought;
      }
      const keepReply = !failed && Boolean(fullContent.trim());
      setMessages(prev => {
        const last = prev[prev.length - 1];
        if (last?.id !== assistantMsg.id || last.role !== 'assistant') return prev;
        if (!keepReply) return prev.slice(0, -1);
        return [
          ...prev.slice(0, -1),
          {
            ...last,
            content: fullContent,
            thought: fullThought,
            isStreaming: false,
          },
        ];
      });
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
    }

    if (!stopped && !fullContent.trim()) throw new Error('Schema returned an empty reply');
    return { content: fullContent, thought: fullThought };
  }, [contextMode, selectedModel]);

  // ── Persist a completed turn ──
  const persistTurn = useCallback(async (turn: Message[]) => {
    const result = await saveConversation({
      conversationId: activeIdRef.current,
      messages: turn.map(m => ({ role: m.role as 'user' | 'assistant', content: m.content, thought: m.thought })),
    });
    if (!result.success) return;
    activeIdRef.current = result.id;
    setActiveId(result.id);
    setConversations(await listConversations());
  }, []);

  // ── Send ──
  const handleSend = async (overrideInput?: string) => {
    const text = (overrideInput ?? input).trim();
    if (!text || isLoading) return;

    const userMsg: Message = { id: Date.now().toString(), role: 'user', content: text };
    const newMessages = [...messages, userMsg];
    stickToBottomRef.current = true;
    setMessages(newMessages);
    setInput('');
    if (inputRef.current) { inputRef.current.style.height = 'auto'; }
    setResponseFailed(false);
    setIsLoading(true);

    try {
      const reply = await streamResponse(newMessages);
      if (reply.content.trim()) {
        void persistTurn([...newMessages, { id: 'saved', role: 'assistant', ...reply }]);
      }
    } catch (error) {
      if ((error as Error).name !== 'AbortError') {
        setResponseFailed(true);
      }
    } finally {
      setIsLoading(false);
      setAnalysisStatus('idle');
      inputRef.current?.focus();
    }
  };

  const handleStop = () => {
    abortControllerRef.current?.abort();
  };

  // ── Regenerate ──
  const handleRegenerate = async () => {
    if (messages.length === 0 || isLoading) return;
    const isLastAI = messages[messages.length - 1].role === 'assistant';
    const keep     = isLastAI ? messages.slice(0, -1) : messages;
    if (keep.length === 0 || keep[keep.length - 1].role !== 'user') return;
    stickToBottomRef.current = true;
    setMessages(keep);
    setResponseFailed(false);
    setIsLoading(true);
    try {
      const reply = await streamResponse(keep);
      if (reply.content.trim()) {
        void persistTurn([...keep, { id: 'saved', role: 'assistant', ...reply }]);
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') {
        setResponseFailed(true);
      }
    } finally {
      setIsLoading(false);
      setAnalysisStatus('idle');
    }
  };

  // ── New chat ──
  const handleClear = () => {
    if (isLoading) return;
    stickToBottomRef.current = true;
    setMessages([]);
    setResponseFailed(false);
    setActiveId(null);
    activeIdRef.current = null;
    setShowScrollToLatest(false);
  };

  // ── Load a saved conversation ──
  const handleLoadConversation = async (id: string) => {
    if (isLoading) return;
    const stored = await loadConversation(id);
    if (!stored) {
      toast.error('That conversation is no longer available.');
      setConversations(await listConversations());
      return;
    }
    stickToBottomRef.current = true;
    setResponseFailed(false);
    setMessages(stored.map((m, i) => ({ id: `${id}-${i}`, role: m.role, content: m.content, thought: m.thought })));
    setActiveId(id);
    activeIdRef.current = id;
    setShowScrollToLatest(false);
    setSidebarOpen(false);
  };

  const handleDeleteConversation = async (id: string) => {
    const result = await deleteConversation(id);
    if (!result.success) {
      toast.error(result.error || 'Could not delete that conversation.');
      return;
    }
    if (activeIdRef.current === id) {
      setActiveId(null);
      activeIdRef.current = null;
    }
    setConversations(await listConversations());
  };

  const currentModel = MODELS.find(m => m.id === selectedModel);
  const activeConversation = conversations.find(c => c.id === activeId);
  const contextCount = watchlist.length + news.length;

  // ─────────────────────────────────────────
  // Context Sidebar Content
  // ─────────────────────────────────────────
  const sidebarContent = chatOnly ? (
    <div className="flex h-full flex-col overflow-hidden bg-[var(--neu-surface)]">
      <div className="shrink-0 border-b border-[var(--neu-rim-dark)]/25 px-4 py-3.5 flex items-center justify-between">
        <h2 className="text-xs font-bold font-mono uppercase tracking-wider text-text-primary">Chat History</h2>
        <button
          onClick={() => setSidebarOpen(false)}
          className="rounded-lg p-1.5 text-text-muted hover:text-text-primary transition hover:bg-[var(--neu-surface-raised)] cursor-pointer"
          aria-label="Close history"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto p-3 space-y-1.5 custom-scrollbar">
        <button
          onClick={() => { handleClear(); setSidebarOpen(false); }}
          disabled={isLoading}
          className="mb-1 flex w-full items-center gap-2 rounded-xl border border-[var(--neu-rim)] bg-[var(--neu-surface-raised)]/70 px-3 py-2 text-xs font-semibold text-text-secondary transition hover:border-amber-500/40 hover:text-amber-500 disabled:opacity-50 cursor-pointer shadow-xs"
        >
          <Plus className="h-3.5 w-3.5" />New conversation
        </button>

        {contextLoading ? (
          <div className="flex justify-center py-8">
            <Spinner className="w-4 h-4 text-amber-500" />
          </div>
        ) : conversations.length === 0 ? (
          <div className="flex h-full flex-col items-center gap-2 py-8 text-xs text-text-muted">
            <MessageSquare className="h-6 w-6 opacity-30" />
            <span>No saved conversations</span>
          </div>
        ) : (
          conversations.map(c => (
            <div
              key={c.id}
              className={`group flex items-center gap-1 rounded-xl border transition-all ${
                c.id === activeId
                  ? 'border-amber-500/40 bg-amber-500/10 text-amber-500 shadow-xs'
                  : 'border-[var(--neu-rim)]/50 bg-[var(--neu-surface)] hover:bg-[var(--neu-surface-raised)] text-text-secondary'
              }`}
            >
              <button
                onClick={() => { handleLoadConversation(c.id); setSidebarOpen(false); }}
                disabled={isLoading}
                className="min-w-0 flex-1 px-3 py-2 text-left disabled:opacity-50 cursor-pointer"
              >
                <span className="block truncate text-xs font-semibold">{c.title}</span>
                <span className="mt-0.5 block text-[10px] font-mono text-text-muted">
                  {c.messageCount} msg{c.messageCount === 1 ? '' : 's'} · {new Date(c.updatedAt).toLocaleDateString()}
                </span>
              </button>
              <button
                onClick={() => handleDeleteConversation(c.id)}
                aria-label={`Delete conversation "${c.title}"`}
                className="mr-1.5 shrink-0 rounded p-1 text-text-muted opacity-0 group-hover:opacity-100 hover:text-rose-500 transition cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  ) : (
    <div className="flex h-full flex-col overflow-hidden bg-[var(--neu-surface)]">
      {/* Sidebar Header */}
      <div className="shrink-0 border-b border-[var(--neu-rim-dark)]/25 px-4 py-3.5 relative">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-amber-500" />
            <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-text-primary">
              Market Context
            </h2>
          </div>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded-full border border-amber-500/30 bg-amber-500/10 text-amber-500 font-bold">
            {contextCount} signals
          </span>
        </div>
        <p className="mt-1 text-[11px] text-text-muted leading-tight">
          {contextMode === 'off'
            ? 'Context offline for the next query.'
            : contextMode === 'auto'
              ? 'Intelligent market intent resolver active.'
              : 'Continuous active context enabled.'}
        </p>
        <button
          onClick={() => setSidebarOpen(false)}
          className="absolute right-3 top-3 rounded-lg p-1 text-text-muted hover:text-text-primary hover:bg-[var(--neu-surface-raised)] lg:hidden cursor-pointer"
          aria-label="Close market context"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {contextLoading ? (
        <div className="flex-1 flex items-center justify-center">
          <Spinner className="w-5 h-5 text-amber-500" />
        </div>
      ) : (
        <Tabs defaultValue="watchlist" className="flex-1 flex flex-col overflow-hidden">
          {/* Segmented Tab Controls (No harsh borders) */}
          <div className="p-2 border-b border-[var(--neu-rim-dark)]/20">
            <TabsList className="h-9 w-full rounded-xl border border-[var(--neu-rim)]/50 bg-[var(--neu-surface-raised)]/70 p-1 flex items-center gap-1">
              <TabsTrigger
                value="watchlist"
                className="flex-1 gap-1 text-[11px] font-semibold rounded-lg transition-all data-[state=active]:bg-[var(--neu-surface)] data-[state=active]:text-text-primary data-[state=active]:font-bold data-[state=active]:shadow-xs text-text-muted hover:text-text-primary py-1 cursor-pointer"
              >
                <Eye className="h-3 w-3" />
                <span>Watchlist</span>
                <span className="text-[9px] font-mono opacity-80">({watchlist.length})</span>
              </TabsTrigger>
              <TabsTrigger
                value="news"
                className="flex-1 gap-1 text-[11px] font-semibold rounded-lg transition-all data-[state=active]:bg-[var(--neu-surface)] data-[state=active]:text-text-primary data-[state=active]:font-bold data-[state=active]:shadow-xs text-text-muted hover:text-text-primary py-1 cursor-pointer"
              >
                <Newspaper className="h-3 w-3" />
                <span>News</span>
                <span className="text-[9px] font-mono opacity-80">({news.length})</span>
              </TabsTrigger>
              <TabsTrigger
                value="chats"
                className="flex-1 gap-1 text-[11px] font-semibold rounded-lg transition-all data-[state=active]:bg-[var(--neu-surface)] data-[state=active]:text-text-primary data-[state=active]:font-bold data-[state=active]:shadow-xs text-text-muted hover:text-text-primary py-1 cursor-pointer"
              >
                <MessageSquare className="h-3 w-3" />
                <span>Chats</span>
                <span className="text-[9px] font-mono opacity-80">({conversations.length})</span>
              </TabsTrigger>
            </TabsList>
          </div>

          {/* ── WATCHLIST TAB ── */}
          <TabsContent value="watchlist" className="flex-1 overflow-y-auto p-3 space-y-2 mt-0 custom-scrollbar">
            {watchlist.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full gap-2 text-xs text-text-muted py-8 font-mono">
                <Eye className="w-8 h-8 opacity-30" />
                <span>No watchlist items</span>
              </div>
            ) : (
              watchlist.map(item => (
                <button
                  key={item.symbol}
                  onClick={() => { handleSend(`Analyze ${item.symbol} — ${item.company}`); setSidebarOpen(false); }}
                  className="neu-card group w-full rounded-xl border border-[var(--neu-rim)]/60 bg-[var(--neu-surface)] p-2.5 sm:p-3 text-left transition-all hover:border-amber-500/40 hover:bg-[var(--neu-surface-raised)] cursor-pointer shadow-2xs"
                  title="Tap to analyze this ticker"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-black font-mono leading-tight text-amber-500 group-hover:text-amber-400">
                        {item.symbol}
                      </p>
                      <p className="text-[11px] text-text-muted truncate mt-0.5">{item.company}</p>
                    </div>
                    <div className="text-right shrink-0 font-mono">
                      <p className="text-xs font-bold text-text-primary">{item.priceFormatted}</p>
                      <p className={`text-[10px] font-bold mt-0.5 ${item.changeFormatted.includes('-') ? 'text-rose-500' : 'text-emerald-500'}`}>
                        {item.changeFormatted}
                      </p>
                    </div>
                  </div>
                </button>
              ))
            )}
          </TabsContent>

          {/* ── NEWS TAB ── */}
          <TabsContent value="news" className="flex-1 overflow-y-auto p-3 space-y-2.5 mt-0 custom-scrollbar">
            {news.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full gap-2 text-xs text-text-muted py-8 font-mono">
                <Newspaper className="w-8 h-8 opacity-30" />
                <span>No recent news</span>
              </div>
            ) : (
              news.map((article, idx) => {
                const isBullish = article.direction?.toLowerCase() === 'bullish';
                const isBearish = article.direction?.toLowerCase() === 'bearish';
                const sourceName = article.primaryAuthority || article.source || 'Market Wire';

                return (
                  <div
                    key={article.id || idx}
                    className="neu-card group rounded-2xl border border-[var(--neu-rim)]/70 bg-[var(--neu-surface)] p-3 transition-all hover:border-amber-500/40 hover:bg-[var(--neu-surface-raised)] shadow-2xs text-left"
                  >
                    {/* Top tags row */}
                    <div className="flex items-center justify-between gap-1.5 mb-1.5">
                      <div className="flex items-center gap-1.5 overflow-hidden">
                        <span className="inline-block rounded-md border border-amber-500/25 bg-amber-500/10 px-1.5 py-0.5 text-[9px] font-mono font-bold uppercase tracking-wider text-amber-500 truncate">
                          {formatCategory(article.category)}
                        </span>
                        {isBullish && (
                          <span className="inline-flex items-center gap-0.5 rounded-md border border-emerald-500/30 bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-mono font-bold text-emerald-500">
                            <TrendingUp className="w-2.5 h-2.5" /> Bull
                          </span>
                        )}
                        {isBearish && (
                          <span className="inline-flex items-center gap-0.5 rounded-md border border-rose-500/30 bg-rose-500/15 px-1.5 py-0.5 text-[9px] font-mono font-bold text-rose-500">
                            <TrendingDown className="w-2.5 h-2.5" /> Bear
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] font-mono text-text-muted shrink-0">
                        {formatTimeAgo(article.datetime)}
                      </span>
                    </div>

                    {/* Headline */}
                    <h3
                      onClick={() => setSelectedNewsIndex(idx)}
                      className="text-xs font-semibold text-text-primary group-hover:text-amber-500 transition-colors line-clamp-2 leading-relaxed cursor-pointer"
                    >
                      {article.headline}
                    </h3>

                    {/* Tickers pills if present */}
                    {article.tickers && article.tickers.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-2">
                        {article.tickers.slice(0, 4).map((t) => (
                          <span
                            key={t}
                            className="inline-block rounded border border-[var(--neu-rim)] bg-[var(--neu-surface-raised)] px-1.5 py-0.5 text-[9px] font-mono text-text-secondary"
                          >
                            ${t.replace(/^\$/, '')}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Footer with actions */}
                    <div className="mt-2.5 pt-2 border-t border-[var(--neu-rim-dark)]/25 flex items-center justify-between text-[10px]">
                      <span className="font-mono text-text-muted truncate max-w-[110px]" title={sourceName}>
                        {sourceName}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setSelectedNewsIndex(idx)}
                          className="px-2 py-0.5 rounded-lg border border-[var(--neu-rim)] bg-[var(--neu-surface-raised)] font-medium text-text-secondary hover:text-text-primary hover:border-amber-500/30 transition-colors cursor-pointer"
                        >
                          Read
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const query = `Analyze the market impact and trading implications of this headline:\n"${article.headline}" (${sourceName})${article.tickers?.length ? `\nRelated Tickers: ${article.tickers.join(', ')}` : ''}`;
                            void handleSend(query);
                          }}
                          className="flex items-center gap-1 px-2 py-0.5 rounded-lg border border-amber-500/30 bg-amber-500/10 font-medium text-amber-500 hover:bg-amber-500/20 transition-colors cursor-pointer"
                          title="Ask Schema to analyze this news"
                        >
                          <Sparkles className="w-2.5 h-2.5" />
                          <span>Ask Schema</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </TabsContent>

          {/* ── CHATS TAB ── */}
          <TabsContent value="chats" className="mt-0 flex-1 overflow-y-auto p-3 space-y-1.5 custom-scrollbar">
            <button
              onClick={handleClear}
              disabled={isLoading}
              className="mb-2 flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--neu-rim)] bg-[var(--neu-surface-raised)]/70 px-3 py-2 text-xs font-bold text-text-primary transition hover:border-amber-500/40 hover:text-amber-500 disabled:opacity-50 cursor-pointer shadow-xs"
            >
              <Plus className="h-3.5 w-3.5 text-amber-500" />New Conversation
            </button>

            {conversations.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center gap-2 py-8 text-xs text-text-muted font-mono">
                <MessageSquare className="h-8 w-8 opacity-30" />
                <span>No saved conversations</span>
                <span className="max-w-[15rem] text-center text-[10px]">
                  Chats are saved automatically once Schema replies.
                </span>
              </div>
            ) : (
              conversations.map(c => (
                <div
                  key={c.id}
                  className={`group flex items-center gap-1 rounded-xl border transition-all ${
                    c.id === activeId
                      ? 'border-amber-500/40 bg-amber-500/10 text-amber-500 shadow-xs'
                      : 'border-[var(--neu-rim)]/50 bg-[var(--neu-surface)] hover:bg-[var(--neu-surface-raised)] text-text-secondary'
                  }`}
                >
                  <button
                    onClick={() => handleLoadConversation(c.id)}
                    disabled={isLoading}
                    className="min-w-0 flex-1 px-3 py-2.5 text-left disabled:opacity-50 cursor-pointer"
                  >
                    <span className="block truncate text-xs font-bold">{c.title}</span>
                    <span className="mt-0.5 block text-[10px] font-mono text-text-muted">
                      {c.messageCount} msg{c.messageCount === 1 ? '' : 's'} · {new Date(c.updatedAt).toLocaleDateString()}
                    </span>
                  </button>
                  <button
                    onClick={() => handleDeleteConversation(c.id)}
                    aria-label={`Delete conversation "${c.title}"`}
                    className="mr-1.5 shrink-0 rounded p-1 text-text-muted opacity-0 group-hover:opacity-100 hover:text-rose-500 transition cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </TabsContent>
        </Tabs>
      )}
    </div>
  );

  // ─────────────────────────────────────────
  // Main Render
  // ─────────────────────────────────────────
  return (
    <div className={`${chatOnly ? 'h-full bg-[var(--neu-surface)] text-text-primary' : 'h-below-header bg-[var(--neu-surface)] text-text-primary'} flex flex-col overflow-hidden`}>

      {/* ── Top Header Bar ── */}
      {chatOnly ? (
        <header className="shrink-0 flex items-center justify-between px-3 sm:px-4 py-2 sm:py-2.5 border-b border-[var(--neu-rim-dark)]/25 bg-[var(--neu-surface)]/90 backdrop-blur-xl">
          <div className="flex items-center gap-2 min-w-0">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/10">
              <SchemaMark className="h-4 w-4 text-amber-500" />
            </div>
            <div className="min-w-0">
              <h2 className="text-xs sm:text-[13px] font-bold text-text-primary tracking-tight truncate">Schema AI</h2>
              {activeSymbol && (
                <span className="text-[9px] font-mono font-bold text-amber-500 leading-none">{activeSymbol}</span>
              )}
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <Select value={selectedModel} onValueChange={setSelectedModel} disabled={isLoading}>
              <SelectTrigger className="h-7 w-[96px] rounded-lg border border-[var(--neu-rim)] bg-[var(--neu-surface-raised)] text-[10px] text-text-secondary focus:ring-0 px-2 cursor-pointer">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="bg-[var(--neu-surface)] border border-[var(--neu-rim)]">
                {MODELS.map(m => (
                  <SelectItem key={m.id} value={m.id} className={`text-[10px] cursor-pointer ${m.color}`}>
                    {m.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <button onClick={() => setSidebarOpen(true)} disabled={isLoading} className="text-text-muted hover:text-amber-500 p-1 rounded-lg hover:bg-[var(--neu-surface-raised)] cursor-pointer" title="History">
              <MessageSquare className="h-4 w-4" />
            </button>
            <button onClick={handleClear} disabled={isLoading} className="text-text-muted hover:text-amber-500 p-1 rounded-lg hover:bg-[var(--neu-surface-raised)] cursor-pointer" title="New Chat">
              <RefreshCw className="h-4 w-4" />
            </button>
            {onClose && (
              <button onClick={onClose} className="text-text-muted hover:text-text-primary p-1 rounded-lg hover:bg-[var(--neu-surface-raised)] ml-0.5 cursor-pointer" title="Close">
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </header>
      ) : (
        <header className="shrink-0 border-b border-[var(--neu-rim-dark)]/25 bg-[var(--neu-surface)]/90 px-4 py-3 backdrop-blur-xl sm:px-6 shadow-2xs">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">

            {/* Left: Brand & Status */}
            <div className="flex items-center gap-3 min-w-0">
              <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-500/35 bg-gradient-to-br from-amber-500/20 to-amber-500/5 shadow-xs">
                <SchemaMark className="h-5 w-5 text-amber-500" />
                <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full border-2 border-[var(--neu-surface)] bg-emerald-500 animate-pulse" aria-hidden />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h1 className="truncate text-sm sm:text-base font-black tracking-tight text-text-primary">Schema AI</h1>
                  <span className="hidden rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[9px] font-mono font-bold uppercase tracking-wider text-emerald-500 xs:inline">
                    Online
                  </span>
                </div>
                <p className="hidden truncate text-[11px] font-mono text-text-muted sm:block">
                  {activeConversation?.title || 'Quantitative research, sentiment & technical catalysts'}
                </p>
              </div>

              {/* Current Model Pill */}
              <span className={`hidden sm:inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[10px] font-mono font-bold ${currentModel?.badgeBg} ${currentModel?.color}`}>
                <Zap className="h-3 w-3" />
                {currentModel?.name}
              </span>
            </div>

            {/* Right: Controls */}
            {!chatOnly && (
              <div className="flex items-center gap-2 shrink-0">
                {/* Context Mode Selector */}
                <Select
                  value={contextMode}
                  onValueChange={value => setContextMode(value as AnalystContextMode)}
                  disabled={isLoading}
                >
                  <SelectTrigger
                    aria-label="Context mode"
                    className="h-9 w-[84px] sm:w-[110px] rounded-xl border border-[var(--neu-rim)] bg-[var(--neu-surface-raised)]/70 text-xs text-text-secondary cursor-pointer shadow-xs"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="border border-[var(--neu-rim)] bg-[var(--neu-surface)] text-text-primary rounded-xl shadow-lg">
                    {(Object.keys(CONTEXT_MODE_LABELS) as AnalystContextMode[]).map(mode => (
                      <SelectItem key={mode} value={mode} className="cursor-pointer text-xs font-mono">
                        Context: {CONTEXT_MODE_LABELS[mode]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                {/* Model Selector */}
                <Select value={selectedModel} onValueChange={setSelectedModel} disabled={isLoading}>
                  <SelectTrigger className="h-9 w-[116px] sm:w-[160px] rounded-xl border border-[var(--neu-rim)] bg-[var(--neu-surface-raised)]/70 text-xs text-text-primary cursor-pointer shadow-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-[var(--neu-surface)] border border-[var(--neu-rim)] text-text-primary rounded-xl shadow-lg">
                    {MODELS.map(m => (
                      <SelectItem key={m.id} value={m.id} className={`text-xs cursor-pointer font-mono ${m.color}`}>
                        {m.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                {/* New Chat Button */}
                {messages.length > 0 && (
                  <button
                    onClick={handleClear}
                    disabled={isLoading}
                    className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-[var(--neu-rim)] bg-[var(--neu-surface-raised)]/70 px-3 py-2 text-xs font-semibold text-text-secondary hover:text-amber-500 hover:border-amber-500/40 transition-all cursor-pointer shadow-xs"
                    title="New chat"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>New chat</span>
                  </button>
                )}

                {/* Mobile Sidebar Drawer Toggle */}
                <button
                  onClick={() => setSidebarOpen(v => !v)}
                  className="rounded-xl border border-[var(--neu-rim)] bg-[var(--neu-surface-raised)]/70 p-2 text-text-secondary hover:text-amber-500 transition-all lg:hidden cursor-pointer shadow-xs"
                  aria-label={sidebarOpen ? 'Close market context' : 'Open market context'}
                  title="Market context"
                >
                  {sidebarOpen ? <PanelRightClose className="w-4 h-4" /> : <PanelRightOpen className="w-4 h-4" />}
                </button>
              </div>
            )}
          </div>
        </header>
      )}

      {/* ── Main Chat Column & Sidebar Layout ── */}
      <div className="flex-1 flex overflow-hidden relative">

        {/* ── Chat Transcript Area ── */}
        <div className="flex-1 flex flex-col overflow-hidden min-w-0">

          {/* Messages Scroll Area */}
          <div
            ref={scrollPaneRef}
            onScroll={handleTranscriptScroll}
            className="relative flex-1 space-y-4 overflow-y-auto px-3 py-4 sm:px-6 sm:py-6 custom-scrollbar"
            role="log"
            aria-label="Schema conversation"
            aria-live="polite"
          >
            <div className="max-w-3xl mx-auto w-full space-y-4">

              {/* Empty State */}
              {messages.length === 0 && (
                <div className={`flex flex-col items-center justify-center h-full ${chatOnly ? 'py-6 sm:py-10' : 'gap-6 pt-6 sm:pt-12'}`}>
                  {chatOnly && (
                    <div className="flex flex-col items-center justify-center text-center px-3 py-4 sm:py-6 max-w-sm mx-auto w-full">
                      <div className="relative mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-500/30 bg-amber-500/10 shadow-sm">
                        <SchemaMark className="h-6 w-6 text-amber-500" />
                        <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border border-[var(--neu-surface)] bg-emerald-500" />
                      </div>
                      <h3 className="text-xs sm:text-sm font-bold text-text-primary">
                        {activeSymbol ? `Schema AI · ${activeSymbol}` : 'Schema AI Market Intelligence'}
                      </h3>
                      <p className="mt-1 text-xs text-text-muted leading-relaxed max-w-xs font-mono">
                        Ask about technical setups, catalysts, support & resistance, or watchlist signals.
                      </p>
                      <div className="mt-3 flex flex-wrap justify-center gap-1.5 w-full">
                        {[
                          activeSymbol ? `Analyze ${activeSymbol} setup` : 'Market trends today',
                          activeSymbol ? `Support & resistance` : 'Top stock movers',
                          'Market sentiment',
                          'Risk assessment',
                        ].map((chip) => (
                          <button
                            key={chip}
                            type="button"
                            onClick={() => handleSend(chip)}
                            className="rounded-xl border border-[var(--neu-rim)] bg-[var(--neu-surface-raised)]/70 px-2.5 py-1 text-[10px] font-medium text-text-secondary transition-all hover:border-amber-500/40 hover:text-amber-500 active:scale-95 cursor-pointer"
                          >
                            {chip}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {!chatOnly && (
                    <div className="flex flex-col items-center gap-3 text-center">
                      <div className="relative flex items-center justify-center rounded-3xl border border-amber-500/35 bg-gradient-to-br from-amber-500/20 via-amber-500/10 to-transparent shadow-sm h-16 w-16 sm:h-20 sm:w-20">
                        <SchemaMark className="text-amber-500 h-8 w-8 sm:h-10 sm:w-10" />
                        <span className="absolute -bottom-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 text-[9px] font-mono font-bold uppercase tracking-wider text-emerald-500">
                          Ready
                        </span>
                      </div>
                      <div>
                        <p className="font-black tracking-tight text-text-primary text-lg sm:text-2xl">
                          What are we researching?
                        </p>
                        <p className="mx-auto mt-1.5 max-w-md text-xs sm:text-sm text-text-muted leading-relaxed">
                          Ask about any ticker, crypto mover, macroeconomic catalyst, or your active portfolio.
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Prompt Chips */}
                  {!chatOnly && (
                    <div className="flex flex-wrap justify-center gap-2 max-w-lg">
                      {PROMPT_CHIPS.map(chip => (
                        <button
                          key={chip}
                          onClick={() => handleSend(chip)}
                          className="rounded-xl border border-[var(--neu-rim)] bg-[var(--neu-surface-raised)]/70 font-semibold text-text-secondary transition-all hover:border-amber-500/40 hover:text-amber-500 px-3.5 py-2 text-xs cursor-pointer shadow-xs active:scale-[0.98]"
                        >
                          {chip}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Messages List */}
              {messages.map(message => {
                const thoughtContent = message.thought || (() => {
                  const m = message.content.match(/\[THOUGHT\]([\s\S]*?)(\[\/THOUGHT\]|$)/);
                  return m ? m[1] : null;
                })();
                const mainContent = message.content.replace(/\[THOUGHT\][\s\S]*?(\[\/THOUGHT\]|$)/g, '').trim();

                return (
                  <div
                    key={message.id}
                    className={`flex items-end gap-2.5 ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    {message.role === 'assistant' && (
                      <div className={`mb-1 hidden shrink-0 items-center justify-center rounded-xl border border-[var(--neu-rim)] bg-[var(--neu-surface-raised)] sm:flex ${chatOnly ? 'h-7 w-7' : 'h-8.5 w-8.5'}`} aria-hidden>
                        <Bot className={`text-amber-500 ${chatOnly ? 'h-3.5 w-3.5' : 'h-4 w-4'}`} />
                      </div>
                    )}

                    <div className={`group relative max-w-[92%] sm:max-w-2xl ${
                      message.role === 'user'
                        ? (chatOnly
                           ? 'rounded-2xl bg-[var(--neu-surface-raised)] border border-[var(--neu-rim)] px-3.5 py-2.5 text-text-primary shadow-xs'
                           : 'rounded-2xl rounded-br-sm bg-gradient-to-r from-amber-400 to-amber-500 px-4 py-3 font-medium text-stone-950 shadow-sm')
                        : (chatOnly
                           ? 'px-0 py-1 text-text-primary'
                           : 'neu-card rounded-2xl rounded-bl-sm border border-[var(--neu-rim)] bg-[var(--neu-surface)] px-4 py-3.5 text-text-primary shadow-xs')
                    }`}>

                      {message.role === 'assistant' && !chatOnly && (
                        <div className="mb-2 flex items-center justify-between gap-4 text-[10px] font-mono font-bold uppercase tracking-wider text-text-muted">
                          <span className="flex items-center gap-1.5 text-amber-500">
                            <Sparkles className="h-3 w-3" />
                            Schema Analysis
                          </span>
                          {mainContent && <CopyButton text={mainContent} />}
                        </div>
                      )}

                      {/* Thought block */}
                      {message.role === 'assistant' && thoughtContent && (
                        <ThoughtBlock content={thoughtContent} isStreaming={message.isStreaming} />
                      )}

                      {/* Markdown body */}
                      <div className={`prose max-w-none break-words leading-relaxed ${message.role === 'user' ? (chatOnly ? 'text-xs text-right' : 'text-sm text-right') : (chatOnly ? 'text-xs' : 'text-sm')}`}>
                        <ReactMarkdown remarkPlugins={[remarkGfm]} components={message.role === 'user' && !chatOnly ? USER_MD_COMPONENTS : MD_COMPONENTS}>
                          {mainContent || (message.isStreaming ? 'Generating analysis…' : '')}
                        </ReactMarkdown>
                      </div>
                    </div>
                  </div>
                );
              })}

              {responseFailed && (
                <MarketPanelFeedback onRetry={() => void handleRegenerate()}>
                  Schema couldn’t finish this response.
                </MarketPanelFeedback>
              )}

              {/* Streaming / Analysis Status Indicator */}
              {isLoading && (
                <div className="flex items-end gap-2.5">
                  <div className="mb-1 hidden h-8.5 w-8.5 shrink-0 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/10 sm:flex" aria-hidden>
                    <Bot className="h-4 w-4 text-amber-500" />
                  </div>
                  <div className="neu-card flex items-center gap-3 rounded-2xl rounded-bl-sm border border-[var(--neu-rim)] bg-[var(--neu-surface)] px-4 py-3 shadow-xs">
                    <Spinner className="h-4 w-4 text-amber-500" />
                    <span className="text-xs font-mono text-text-muted">
                      {analysisStatus === 'preparing-context'
                        ? 'Synthesizing market context & order signals…'
                        : analysisStatus === 'writing'
                          ? 'Streaming quant analysis…'
                          : 'Computing answer…'}
                    </span>
                  </div>
                </div>
              )}

            </div>

            {/* Jump to Latest Floating Button */}
            {showScrollToLatest && (
              <button
                onClick={handleJumpToLatest}
                className="sticky bottom-4 left-full z-10 ml-auto flex items-center gap-1.5 rounded-full border border-[var(--neu-rim)] bg-[var(--neu-surface)] px-3.5 py-2 text-xs font-mono font-bold text-text-primary shadow-md backdrop-blur transition hover:border-amber-500/50 hover:text-amber-500 cursor-pointer"
                aria-label="Jump to latest message"
              >
                <ArrowDown className="h-3.5 w-3.5" />
                Latest
              </button>
            )}
          </div>

          {/* ── Input Bar / Composer ── */}
          <div className={`shrink-0 ${chatOnly ? 'px-3 py-2 sm:px-4 sm:py-2.5 pb-safe' : 'border-t border-[var(--neu-rim-dark)]/25 bg-[var(--neu-surface)]/80 backdrop-blur-xl px-3 py-3 pb-safe-4 sm:px-6 sm:py-4'}`}>
            <div className="max-w-3xl mx-auto space-y-2">

              {/* Regenerate Action Row */}
              {messages.length > 0 && !isLoading && !chatOnly && (
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    onClick={handleRegenerate}
                    disabled={isLoading}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--neu-rim)] bg-[var(--neu-surface-raised)]/70 px-3 py-1.5 text-xs font-mono font-semibold text-text-secondary hover:text-amber-500 hover:border-amber-500/40 transition-all cursor-pointer shadow-2xs"
                  >
                    <RefreshCw className="w-3 h-3" />
                    Regenerate
                  </button>
                  <button
                    onClick={handleClear}
                    className="inline-flex items-center gap-1 text-xs font-mono text-text-muted hover:text-amber-500 transition px-2 py-1 rounded sm:hidden cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />New chat
                  </button>
                  <button
                    onClick={() => setSidebarOpen(v => !v)}
                    className="lg:hidden inline-flex items-center gap-1 text-xs font-mono text-text-muted hover:text-amber-500 transition px-2 py-1 rounded ml-auto cursor-pointer"
                  >
                    <Eye className="w-3 h-3" />Context
                  </button>
                </div>
              )}

              {/* Neumorphic Input Box */}
              <div className={chatOnly
                ? 'rounded-2xl border border-[var(--neu-rim)] bg-[var(--neu-surface-raised)]/70 p-1 flex items-center shadow-xs'
                : 'neu-card rounded-2xl border border-[var(--neu-rim)] bg-[var(--neu-surface)] shadow-xs transition-all focus-within:border-amber-500/50 p-1.5'}>
                <div className={`flex w-full ${chatOnly ? 'items-center gap-1.5' : 'items-end gap-2'}`}>
                  <textarea
                    ref={inputRef}
                    rows={1}
                    value={input}
                    onChange={handleInputChange}
                    onKeyDown={e => {
                      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); }
                    }}
                    placeholder={chatOnly ? "Message Schema..." : "Ask Schema a market, ticker, or catalyst question…"}
                    disabled={isLoading}
                    aria-label="Ask Schema"
                    className={`flex-1 resize-none overflow-y-auto bg-transparent leading-relaxed text-text-primary placeholder:text-text-muted focus:outline-none disabled:opacity-50 ${chatOnly ? 'max-h-[80px] min-h-[18px] px-2.5 py-1 text-xs' : 'max-h-[140px] min-h-10 px-3 py-2.5 text-xs sm:text-sm font-sans'}`}
                    style={{ height: 'auto' }}
                  />

                  {/* Send / Stop Button */}
                  <Button
                    onClick={isLoading ? handleStop : () => handleSend()}
                    disabled={!isLoading && !input.trim()}
                    className={chatOnly
                      ? `shrink-0 rounded-xl bg-amber-500 text-stone-950 font-bold h-7 w-7 p-0 flex items-center justify-center cursor-pointer ${!isLoading && !input.trim() ? 'opacity-50' : ''}`
                      : isLoading
                        ? `shrink-0 gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/15 font-bold text-rose-400 hover:bg-rose-500/25 h-10 px-3 sm:px-4 cursor-pointer`
                        : `shrink-0 gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-stone-950 font-bold h-10 px-3 sm:px-5 shadow-sm active:scale-[0.98] cursor-pointer`}
                    aria-label={isLoading ? 'Stop generating response' : 'Send message'}
                  >
                    {isLoading ? <CircleStop className={chatOnly ? "h-3.5 w-3.5" : "h-4 w-4"} /> : <Send className={chatOnly ? "h-3.5 w-3.5 ml-0.5" : "h-4 w-4"} />}
                    {!chatOnly && <span className="hidden sm:inline text-xs font-mono font-bold uppercase">{isLoading ? 'Stop' : 'Send'}</span>}
                  </Button>
                </div>
              </div>

              {/* Bottom Telemetry Legend */}
              {chatOnly && (
                <p className="text-center text-[9px] font-mono text-text-muted mt-1 line-clamp-1">
                  Schema AI can make mistakes. Verify important financial data.
                </p>
              )}
              {!chatOnly && (
                <p className="text-center text-[10px] font-mono text-text-muted">
                  <span className="hidden sm:inline">Press </span><kbd className="rounded border border-[var(--neu-rim)] bg-[var(--neu-surface-raised)] px-1 py-0.5 text-[9px]">Enter</kbd><span className="hidden sm:inline"> to send · </span><kbd className="rounded border border-[var(--neu-rim)] bg-[var(--neu-surface-raised)] px-1 py-0.5 text-[9px]">Shift+Enter</kbd> new line
                  <span className="ml-2 text-text-muted/60">Context {CONTEXT_MODE_LABELS[contextMode].toLowerCase()} · Educational & simulation only</span>
                </p>
              )}
            </div>
          </div>
        </div>

        {/* ── Desktop Context Sidebar ── */}
        {!chatOnly && (
          <aside className="hidden lg:flex w-72 xl:w-80 border-l border-[var(--neu-rim-dark)]/25 bg-[var(--neu-surface)] flex-col overflow-hidden shrink-0">
            {sidebarContent}
          </aside>
        )}

        {/* ── Mobile Sidebar Drawer Overlay ── */}
        {sidebarOpen && (
          <>
            <div
              className="absolute inset-0 z-40 bg-black/60 backdrop-blur-xs"
              onClick={() => setSidebarOpen(false)}
              aria-hidden
            />
            <aside
              className={`absolute inset-y-0 right-0 z-50 flex w-full max-w-[360px] flex-col overflow-hidden border-l border-[var(--neu-rim)] bg-[var(--neu-surface)] shadow-2xl ${chatOnly ? '' : 'lg:hidden'}`}
              aria-label="Market context"
            >
              {sidebarContent}
            </aside>
          </>
        )}

        {/* ── Market News Reader Modal (Plugged News Engine) ── */}
        {selectedNewsIndex !== null && news.length > 0 && (
          <MarketNewsReaderModal
            articles={news}
            initialIndex={selectedNewsIndex}
            open={selectedNewsIndex !== null}
            onClose={() => setSelectedNewsIndex(null)}
            onAnalyzeInChat={(article) => {
              const query = `Analyze this breaking market news and explain its trading impact:\n\n"${article.headline}"\n\nSource: ${article.primaryAuthority || article.source}${article.summary ? `\nSummary: ${article.summary}` : ''}${article.tickers?.length ? `\nRelated Tickers: ${article.tickers.join(', ')}` : ''}\n\nWhat are the primary catalysts, key risks, and recommended actions for traders?`;
              void handleSend(query);
            }}
          />
        )}
      </div>
    </div>
  );
};

export default AIAnalyst;
