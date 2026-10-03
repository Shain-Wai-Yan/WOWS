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
import { toast } from 'sonner';
import SchemaMark from '@/components/SchemaMark';
import {
  RefreshCw, Send, Newspaper, Eye,
  PanelRightOpen, PanelRightClose, X, Copy, Check,
  ChevronDown, ChevronUp, ExternalLink,
  MessageSquare, Plus, Trash2, ArrowDown, Bot, CircleStop,
} from 'lucide-react';

// ─────────────────────────────────────────
// Constants
// ─────────────────────────────────────────
const MODELS = [
  { id: 'gemini-3.5-flash-lite', name: 'Gemini 3.5 Flash Lite', color: 'text-blue-400' },
  { id: 'gemini-3.1-flash-lite', name: 'Gemini 3.1 Flash Lite', color: 'text-teal-400' },
  { id: 'groq',                  name: 'GPT OSS 120B',          color: 'text-orange-400' },
];

/**
 * How close to the bottom still counts as "following along".
 *
 * Not zero: a streaming answer grows the transcript between the browser
 * painting a scroll position and the next token arriving, so an exact test
 * would flip to "user scrolled away" on its own.
 */
const STICK_TO_BOTTOM_PX = 80;

const PROMPT_CHIPS = [
  "What's Bitcoin doing today?",
  "Analyze my watchlist",
  "Top gaining stocks this week?",
  "Explain P/E ratio",
  "Gold vs USD outlook",
  "Best tech stocks right now?",
];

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

    // Keep a possible prefix of the next marker; the rest is definitely
    // payload and can be rendered immediately.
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

interface NewsArticle {
  headline: string;
  source: string;
  url?: string;
  summary?: string;
  datetime?: number;
  image?: string;
}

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
    <div className="mb-4 rounded-xl border border-line/40 bg-gray-900/50 overflow-hidden">
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-line/30">
        <div className="flex items-center gap-2">
          <div className={`w-1.5 h-1.5 rounded-full ${isStreaming ? 'bg-yellow-500 animate-pulse' : 'bg-gray-600'}`} />
          <span className="text-[10px] font-bold uppercase tracking-widest text-gray-400">Thinking</span>
          {isStreaming && <span className="text-[10px] text-accent-ink/70">streaming…</span>}
        </div>
        {hasMore && (
          <button
            onClick={() => setIsExpanded(v => !v)}
            className="flex items-center gap-1 text-[10px] text-gray-500 hover:text-accent-ink transition"
          >
            {isExpanded ? <><ChevronUp className="w-3 h-3" />Collapse</> : <><ChevronDown className="w-3 h-3" />Expand</>}
          </button>
        )}
      </div>

      <div
        ref={scrollRef}
        className={`px-4 py-3 transition-all duration-300 ${isExpanded ? 'max-h-72 overflow-y-auto' : 'max-h-20 overflow-hidden'}`}
      >
        <p className="text-xs text-gray-400/70 font-mono whitespace-pre-wrap break-words leading-relaxed">
          {content}
          {isStreaming && <span className="inline-block w-1 h-3.5 ml-1 bg-yellow-500/60 rounded-sm animate-pulse" />}
        </p>
      </div>

      {hasMore && !isExpanded && (
        <div className="h-6 bg-gradient-to-t from-gray-900/80 to-transparent -mt-6 pointer-events-none" />
      )}
    </div>
  );
};

// ─────────────────────────────────────────
// CopyButton — QoL feature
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
      className="rounded-md p-1.5 text-gray-500 opacity-0 transition hover:bg-gray-700/70 hover:text-gray-200 focus-visible:opacity-100 group-hover:opacity-100"
      aria-label="Copy message"
      title="Copy message"
    >
      {copied ? <Check className="w-3.5 h-3.5 text-green-400" /> : <Copy className="w-3.5 h-3.5" />}
    </button>
  );
};

// ─────────────────────────────────────────
// Markdown components (memoised)
// ─────────────────────────────────────────
const MD_COMPONENTS: Components = {
  p:          ({ children }) => <p className="text-gray-100 leading-7 mb-3">{children}</p>,
  a:          ({ children, ...p }) => <a {...p} target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:text-blue-300 underline transition">{children}</a>,
  strong:     ({ children }) => <strong className="font-bold text-gray-100">{children}</strong>,
  em:         ({ children }) => <em className="italic text-gray-200">{children}</em>,
  h1:         ({ children }) => <h1 className="text-xl font-bold text-gray-100 mt-4 mb-2">{children}</h1>,
  h2:         ({ children }) => <h2 className="text-lg font-bold text-gray-100 mt-3 mb-2">{children}</h2>,
  h3:         ({ children }) => <h3 className="text-base font-bold text-gray-100 mt-2 mb-1">{children}</h3>,
  table:      ({ children, ...p }) => <div className="overflow-x-auto my-3 rounded-lg border border-line"><table {...p} className="border-collapse w-full text-left text-xs">{children}</table></div>,
  thead:      ({ children, ...p }) => <thead {...p} className="bg-gray-900/80 border-b border-line">{children}</thead>,
  th:         ({ children, ...p }) => <th {...p} className="border border-line px-3 py-2 font-bold text-accent-ink">{children}</th>,
  td:         ({ children, ...p }) => <td {...p} className="border border-line px-3 py-2 text-gray-200">{children}</td>,
  code:       ({ children, ...p }) => <code {...p} className="bg-gray-900/70 rounded px-1.5 py-0.5 text-accent-ink font-mono text-xs">{children}</code>,
  ul:         ({ children }) => <ul className="list-disc ml-5 space-y-1.5 my-2 text-gray-100">{children}</ul>,
  ol:         ({ children }) => <ol className="list-decimal ml-5 space-y-1.5 my-2 text-gray-100">{children}</ol>,
  li:         ({ children }) => <li className="text-gray-100">{children}</li>,
  blockquote: ({ children }) => <blockquote className="border-l-4 border-yellow-500/50 pl-4 py-2 my-3 italic text-gray-300 bg-gray-900/30 rounded">{children}</blockquote>,
};

const USER_MD_COMPONENTS: Components = {
  ...MD_COMPONENTS,
  p:      ({ children }) => <p className="mb-0 text-gray-900 leading-7">{children}</p>,
  strong: ({ children }) => <strong className="font-bold text-gray-900">{children}</strong>,
  em:     ({ children }) => <em className="italic text-gray-900">{children}</em>,
  li:     ({ children }) => <li className="text-gray-900">{children}</li>,
  ul:     ({ children }) => <ul className="my-1 ml-5 list-disc space-y-1 text-gray-900">{children}</ul>,
  ol:     ({ children }) => <ol className="my-1 ml-5 list-decimal space-y-1 text-gray-900">{children}</ol>,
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
  const [watchlist,      setWatchlist     ] = useState<WatchlistItem[]>([]);
  const [news,           setNews          ] = useState<NewsArticle[]>([]);
  const [contextLoading, setContextLoading] = useState(true);
  const [contextMode,    setContextMode   ] = useState<AnalystContextMode>('auto');
  const [analysisStatus, setAnalysisStatus] = useState<'idle' | 'preparing-context' | 'analyzing' | 'writing'>('idle');
  const [sidebarOpen,    setSidebarOpen   ] = useState(false); // mobile sidebar toggle
  const [conversations,  setConversations ] = useState<ConversationSummary[]>([]);
  const [activeId,       setActiveId      ] = useState<string | null>(null);
  const [showScrollToLatest, setShowScrollToLatest] = useState(false);

  const scrollPaneRef  = useRef<HTMLDivElement>(null);
  const inputRef       = useRef<HTMLTextAreaElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  // Whether the reader is parked at the bottom and wants to be carried along.
  // A ref, not state: it is read inside an effect and changes on every scroll
  // event, and re-rendering the transcript on each one would be absurd.
  const stickToBottomRef = useRef(true);
  // Mirrors `activeId` for the async save path. `persistTurn` is memoised and
  // runs after an await, so reading the state variable there would close over
  // whatever it was when the turn started — which for the first turn of a new
  // conversation is null, and would create a second document on every reply.
  const activeIdRef    = useRef<string | null>(null);

  // ── Load context data ──
  // Chat history hydrates after mount alongside it, rather than being server
  // rendered: the page is a client component behind a session, and one more
  // parallel read here costs nothing the other two were not already costing.
  useEffect(() => {
    const loadContext = async () => {
      try {
        const fetchClientNews = async (): Promise<NewsArticle[]> => {
          try {
            const res = await fetch('/api/news');
            if (!res.ok) return [];
            const data = await res.json();
            return (data.articles || []).slice(0, 8);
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
      } catch (e) { console.error(e); }
      finally { setContextLoading(false); }
    };
    loadContext();
  }, []);

  /**
   * Keep the transcript pinned to its own bottom while the answer streams.
   *
   * This used to be `messagesEndRef.current?.scrollIntoView()`, which scrolls
   * *every* scrollable ancestor — not just the transcript. The chat pane is
   * exactly `100dvh - header` tall with the site footer sitting below it, so the
   * document scrolls too, and every streamed token dragged the window down and
   * parked the reader on the footer.
   *
   * Setting `scrollTop` on the pane itself cannot move anything outside it.
   */
  useEffect(() => {
    const pane = scrollPaneRef.current;
    if (!pane || !stickToBottomRef.current) return;
    // Instant, not smooth: a smooth scroll takes ~300ms and a stream emits
    // tokens far faster than that, so the animations queue up and the view
    // ends up chasing a position several tokens stale.
    pane.scrollTop = pane.scrollHeight;
    setShowScrollToLatest(false);
  }, [messages]);

  useEffect(() => { inputRef.current?.focus(); }, []);
  useEffect(() => () => abortControllerRef.current?.abort(), []);

  // Scrolling up to re-read something is a decision to stop following. Without
  // this the next token would yank the reader straight back down.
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

  // Auto-grow textarea
  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInput(e.target.value);
    e.target.style.height = 'auto';
    e.target.style.height = Math.min(e.target.scrollHeight, 140) + 'px';
  };

  // ── Stream helper (shared by send + regenerate) ──
  const streamResponse = useCallback(async (msgs: Message[]) => {
    const latestQuestion = [...msgs].reverse().find(message => message.role === 'user')?.content || '';
    const contextPlan = resolveContextPlan(latestQuestion, contextMode);
    const contextRequired = contextPlan.scope !== 'none';
    setAnalysisStatus(contextRequired ? 'preparing-context' : 'analyzing');

    let clientAnalytics = null;
    if (contextPlan.includePortfolio && typeof window !== 'undefined') {
      try {
        const cached = window.localStorage.getItem('portfolio_analytics_cache');
        if (cached) clientAnalytics = JSON.parse(cached);
      } catch (e) {
        console.warn('Failed to read portfolio analytics from cache', e);
      }
    }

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
          clientAnalytics
        }),
      });
    } catch (error) {
      if (abortControllerRef.current === controller) abortControllerRef.current = null;
      throw error;
    }
    if (!response.ok) {
      if (abortControllerRef.current === controller) abortControllerRef.current = null;
      // The route is gated now, and a session can expire mid-conversation —
      // changing your password elsewhere revokes this one. Without naming it,
      // the catch below just deletes the message you typed and says nothing.
      if (response.status === 401) {
        toast.error('Your session has expired. Sign in again to keep chatting.');
      } else {
        const details = await response.json().catch(() => null) as { error?: string; retryAfterSeconds?: number } | null;
        toast.error(details?.error || 'Schema is unavailable right now. Please try again.');
      }
      throw new Error(`API error ${response.status}`);
    }

    setAnalysisStatus('analyzing');

    const assistantMsg: Message = {
      id: Date.now().toString(),
      role: 'assistant',
      content: '',
      thought: '',
      isStreaming: true,
    };
    setMessages(prev => [...prev, assistantMsg]);

    const reader  = response.body?.getReader();
    if (!reader) {
      if (abortControllerRef.current === controller) abortControllerRef.current = null;
      throw new Error('No stream');
    }
    const decoder = new TextDecoder();
    let fullContent = '', fullThought = '', buffer = '';
    let streamMode: 'content' | 'thought' = 'content';
    let hasWrittenResponse = false;

    let stopped = false;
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
          const u = [...prev];
          const last = u[u.length - 1];
          if (last?.role === 'assistant') {
            last.content = fullContent;
            last.thought = fullThought;
            last.isStreaming = true;
          }
          return u;
        });
      }
      const tail = consumeStreamBuffer(buffer + decoder.decode(), streamMode, true);
      fullContent += tail.content;
      fullThought += tail.thought;
      buffer = tail.buffer;
      setMessages(prev => {
        const u = [...prev];
        const last = u[u.length - 1];
        if (last?.role === 'assistant') {
          last.content = fullContent;
          last.thought = fullThought;
        }
        return u;
      });
    } catch {
      if (!controller.signal.aborted) {
        toast.error('The AI connection was interrupted. Your partial response has been kept; please retry.');
        const tail = consumeStreamBuffer(buffer + decoder.decode(), streamMode, true);
        fullContent += tail.content;
        fullThought += tail.thought;
        setMessages(prev => prev.map(message => message.id === assistantMsg.id
          ? { ...message, content: fullContent, thought: fullThought, isStreaming: false }
          : message));
      }
      stopped = true;
    } finally {
      if (abortControllerRef.current === controller) abortControllerRef.current = null;
    }

    setMessages(prev => {
      const u = [...prev];
      if (u[u.length - 1]?.role === 'assistant') u[u.length - 1].isStreaming = false;
      return u;
    });

    // Returned rather than read back out of state. The loop above mutates the
    // last message object in place inside a setState updater, so anything that
    // reads it afterwards depends on that quirk holding — and persistence is
    // the one caller that must not.
    return { content: fullContent, thought: fullThought, stopped };
  }, [contextMode, selectedModel]);

  // ── Persist a completed turn ──
  // Fire-and-forget: a failed save must not cost the user the answer they are
  // reading. The conversation id comes back on first save and is reused after.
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
    // Sending is an explicit request to see what happens next, so it re-arms
    // following even if the reader had scrolled up to check something first.
    stickToBottomRef.current = true;
    setMessages(newMessages);
    setInput('');
    if (inputRef.current) { inputRef.current.style.height = 'auto'; }
    setIsLoading(true);

    try {
      const reply = await streamResponse(newMessages);
      void persistTurn([...newMessages, { id: 'saved', role: 'assistant', ...reply }]);
    } catch (error) {
      if ((error as Error).name !== 'AbortError') {
        // Keep the user's question visible. Only remove a partially-created
        // assistant bubble if the request failed before it completed.
        setMessages(prev => prev.filter(message => !message.isStreaming));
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
    setIsLoading(true);
    try {
      const reply = await streamResponse(keep);
      // Overwrites the stored conversation, so a regenerated answer replaces
      // the one it replaced on screen rather than accumulating beside it.
      void persistTurn([...keep, { id: 'saved', role: 'assistant', ...reply }]);
    }
    catch (e) {
      if ((e as Error).name !== 'AbortError') {
        console.error(e);
        setMessages(keep);
      }
    }
    finally {
      setIsLoading(false);
      setAnalysisStatus('idle');
    }
  };

  // ── New chat ──
  // No longer destructive. It used to wipe the conversation irrecoverably;
  // now the transcript is already saved, so this just starts a fresh one and
  // the old thread stays in the sidebar.
  const handleClear = () => {
    if (isLoading) return;
    stickToBottomRef.current = true;
    setMessages([]);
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
    // Opening a saved thread lands on its most recent turn, which is where you
    // left off — not at the top of a transcript you have already read.
    stickToBottomRef.current = true;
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
    // Deleting the open conversation leaves the transcript on screen but
    // detached, so the next turn starts a new thread instead of resurrecting
    // the one just deleted.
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
  // Context Sidebar content (shared between desktop + mobile drawer)
  // ─────────────────────────────────────────
  // An element, not a component. It used to be `const SidebarContent = () =>`,
  // which creates a new function identity on every render — React compares
  // element types by reference, sees a different type, and unmounts the whole
  // subtree. `Tabs` keeps its selection in internal state, so that reset the
  // active tab to Watchlist on *any* parent render: every keystroke in the
  // composer, and every token while streaming. Invisible while the tabs were
  // two flavours of reference data; unusable the moment one of them is a chat
  // list you select and then type next to.
  const sidebarContent = chatOnly ? (
    <div className="flex h-full flex-col overflow-hidden bg-surface-1">
      <div className="shrink-0 border-b border-line px-4 py-3 flex items-center justify-between">
        <h2 className="text-[13px] font-semibold tracking-tight text-gray-100">Chat History</h2>
        <button
          onClick={() => setSidebarOpen(false)}
          className="rounded-lg p-1.5 text-gray-500 transition hover:bg-surface-2 hover:text-gray-200"
          aria-label="Close history"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
        <button
          onClick={() => { handleClear(); setSidebarOpen(false); }}
          disabled={isLoading}
          className="mb-1 flex w-full items-center gap-2 rounded-lg border border-line/60 bg-surface-2 px-3 py-2 text-[12px] font-medium text-gray-300 transition hover:border-yellow-500/50 hover:text-accent-ink disabled:opacity-50"
        >
          <Plus className="h-3.5 w-3.5" />New chat
        </button>

        {contextLoading ? (
          <div className="flex justify-center py-8">
            <Spinner className="w-4 h-4 text-accent-ink" />
          </div>
        ) : conversations.length === 0 ? (
          <div className="flex h-full flex-col items-center gap-2 py-8 text-[11px] text-gray-500">
            <MessageSquare className="h-6 w-6 opacity-30" />
            <span>No saved conversations</span>
          </div>
        ) : (
          conversations.map(c => (
            <div
              key={c.id}
              className={`group flex items-center gap-1 rounded-xl border transition ${
                c.id === activeId
                  ? 'border-yellow-500/40 bg-yellow-500/10'
                  : 'border-transparent hover:border-line/60 hover:bg-surface-2'
              }`}
            >
              <button
                onClick={() => { handleLoadConversation(c.id); setSidebarOpen(false); }}
                disabled={isLoading}
                className="min-w-0 flex-1 px-3 py-2 text-left disabled:opacity-50"
              >
                <span className="block truncate text-[12px] font-medium text-gray-200">{c.title}</span>
                <span className="mt-0.5 block text-[10px] text-gray-500">
                  {c.messageCount} message{c.messageCount === 1 ? '' : 's'} ·{' '}
                  {new Date(c.updatedAt).toLocaleDateString()}
                </span>
              </button>
              <button
                onClick={() => handleDeleteConversation(c.id)}
                aria-label={`Delete conversation "${c.title}"`}
                className="mr-1.5 shrink-0 rounded p-1.5 text-gray-600 opacity-0 transition hover:text-red-400 focus-visible:opacity-100 group-hover:opacity-100"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  ) : (
    <div className="flex h-full flex-col overflow-hidden">
      <div className="shrink-0 border-b border-line bg-gray-800/40 px-4 py-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-accent-ink">Research desk</p>
            <h2 className="text-sm font-semibold tracking-tight text-gray-100">Market context</h2>
          </div>
        </div>
        <p className="mt-2 text-[11px] leading-relaxed text-gray-500">
          {contextMode === 'off'
            ? 'Context is off for the next answer.'
            : contextMode === 'auto'
              ? `${contextCount} signals available when relevant.`
              : `${contextCount} signals available for the next answer.`}
        </p>
        {/* close button */}
        <button
          onClick={() => setSidebarOpen(false)}
          className="absolute right-3 top-3 rounded-lg p-1.5 text-gray-500 transition hover:bg-gray-700/60 hover:text-gray-200 lg:hidden"
          aria-label="Close market context"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {contextLoading ? (
        <div className="flex-1 flex items-center justify-center">
          <Spinner className="w-5 h-5 text-accent-ink" />
        </div>
      ) : (
        <Tabs defaultValue="watchlist" className="flex-1 flex flex-col overflow-hidden">
          {/* Three tabs in a 288px column: labels drop below `sm` so the icons
              still have room to breathe rather than three truncated words. */}
          <TabsList className="h-12 w-full shrink-0 rounded-none border-b border-line bg-gray-700/30 px-2">
            <TabsTrigger value="watchlist" className="flex-1 gap-1.5 text-[11px]">
              <Eye className="h-3.5 w-3.5" />Watchlist
              <span className="rounded-full bg-gray-700 px-1.5 py-0.5 text-[9px] text-gray-400">{watchlist.length}</span>
            </TabsTrigger>
            <TabsTrigger value="news" className="flex-1 gap-1.5 text-[11px]">
              <Newspaper className="h-3.5 w-3.5" />News
              <span className="rounded-full bg-gray-700 px-1.5 py-0.5 text-[9px] text-gray-400">{news.length}</span>
            </TabsTrigger>
            <TabsTrigger value="chats" className="flex-1 gap-1.5 text-[11px]">
              <MessageSquare className="h-3.5 w-3.5" />Chats
              <span className="rounded-full bg-gray-700 px-1.5 py-0.5 text-[9px] text-gray-400">{conversations.length}</span>
            </TabsTrigger>
          </TabsList>

          <TabsContent value="chats" className="mt-0 flex-1 overflow-y-auto p-3 space-y-1.5">
            <button
              onClick={handleClear}
              disabled={isLoading}
              className="mb-1 flex w-full items-center gap-2 rounded-lg border border-line/60 bg-gray-700/40 px-3 py-2 text-xs font-semibold text-gray-300 transition hover:border-yellow-500/50 hover:text-accent-ink disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />New chat
            </button>

            {conversations.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center gap-2 py-8 text-xs text-gray-500">
                <MessageSquare className="h-8 w-8 opacity-30" />
                <span>No saved conversations</span>
                <span className="max-w-[15rem] text-center text-[10px] text-gray-600">
                  Chats are saved automatically once Schema replies.
                </span>
              </div>
            ) : (
              conversations.map(c => (
                <div
                  key={c.id}
                  className={`group flex items-center gap-1 rounded-xl border transition ${
                    c.id === activeId
                      ? 'border-yellow-500/40 bg-yellow-500/10 shadow-elev-1'
                      : 'border-transparent hover:border-line/60 hover:bg-gray-700/40'
                  }`}
                >
                  <button
                    onClick={() => handleLoadConversation(c.id)}
                    disabled={isLoading}
                    className="min-w-0 flex-1 px-3 py-2.5 text-left disabled:opacity-50"
                  >
                    <span className="block truncate text-xs font-medium text-gray-200">{c.title}</span>
                    <span className="mt-0.5 block text-[10px] text-gray-500">
                      {c.messageCount} message{c.messageCount === 1 ? '' : 's'} ·{' '}
                      {new Date(c.updatedAt).toLocaleDateString()}
                    </span>
                  </button>
                  <button
                    onClick={() => handleDeleteConversation(c.id)}
                    aria-label={`Delete conversation "${c.title}"`}
                    className="mr-1.5 shrink-0 rounded p-1.5 text-gray-600 opacity-0 transition hover:text-red-400 focus-visible:opacity-100 group-hover:opacity-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </TabsContent>

          <TabsContent value="watchlist" className="flex-1 overflow-y-auto p-3 space-y-2 mt-0">
            {watchlist.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full gap-2 text-xs text-gray-500 py-8">
                <Eye className="w-8 h-8 opacity-30" />
                <span>No watchlist items</span>
              </div>
            ) : (
              watchlist.map(item => (
                <button
                  key={item.symbol}
                  onClick={() => { handleSend(`Analyze ${item.symbol} — ${item.company}`); setSidebarOpen(false); }}
                  className="group w-full rounded-xl border border-line/50 bg-gray-700/30 px-3 py-3 text-left transition hover:border-yellow-500/40 hover:bg-gray-700/60"
                  title="Tap to analyze this stock"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold leading-tight text-accent-ink group-hover:text-accent-ink">{item.symbol}</p>
                      <p className="text-xs text-gray-500 truncate mt-0.5">{item.company}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-semibold text-gray-100">{item.priceFormatted}</p>
                      <p className={`text-xs font-semibold mt-0.5 ${item.changeFormatted.includes('-') ? 'text-red-400' : 'text-green-400'}`}>
                        {item.changeFormatted}
                      </p>
                    </div>
                  </div>
                </button>
              ))
            )}
          </TabsContent>

          <TabsContent value="news" className="flex-1 overflow-y-auto p-3 space-y-2 mt-0">
            {news.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full gap-2 text-xs text-gray-500 py-8">
                <Newspaper className="w-8 h-8 opacity-30" />
                <span>No recent news</span>
              </div>
            ) : (
              news.map((article, idx) => (
                <a
                  key={idx}
                  href={article.url || '#'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex items-start gap-2 rounded-xl border border-line/50 bg-gray-700/30 px-3 py-3 transition hover:border-yellow-500/40 hover:bg-gray-700/50"
                >
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold text-gray-200 group-hover:text-accent-ink transition line-clamp-2 leading-relaxed">
                      {article.headline}
                    </p>
                    <p className="text-[10px] text-gray-500 mt-1.5 font-medium">{article.source}</p>
                  </div>
                  <ExternalLink className="w-3 h-3 text-gray-500 group-hover:text-accent-ink/60 shrink-0 mt-0.5 transition" />
                </a>
              ))
            )}
          </TabsContent>
        </Tabs>
      )}
    </div>
  );

  // ─────────────────────────────────────────
  // Render
  // ─────────────────────────────────────────
  return (
    // `h-below-header` is `100dvh` minus the app header, so the composer stays
    // on screen: `h-screen` here overflowed the viewport by the height of the
    // sticky site header (and ignored mobile browser chrome entirely).
    <div className={`${chatOnly ? 'h-full bg-surface-1 text-gray-100' : 'h-below-header bg-gray-900 text-gray-100'} flex flex-col overflow-hidden`}>

      {/* ── Top Header ── */}
      {chatOnly ? (
        <header className="shrink-0 flex items-center justify-between px-3 sm:px-4 py-2 sm:py-2.5 border-b border-line bg-surface-1">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <div className="flex h-6 w-6 sm:h-7 sm:w-7 shrink-0 items-center justify-center rounded-full bg-surface-2 border border-line">
              <SchemaMark className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-accent-ink" />
            </div>
            <div className="min-w-0">
              <h2 className="text-xs sm:text-[13px] font-semibold text-gray-100 tracking-tight truncate">Schema AI</h2>
              {activeSymbol && (
                <span className="text-[9px] font-mono font-bold text-accent-ink leading-none">{activeSymbol}</span>
              )}
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <Select value={selectedModel} onValueChange={setSelectedModel} disabled={isLoading}>
              <SelectTrigger className="h-6 sm:h-7 w-[82px] sm:w-[96px] rounded-full border-line bg-surface-2 text-[9.5px] sm:text-[10px] text-gray-300 focus:ring-0 px-2">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="bg-surface-1 border-line">
                {MODELS.map(m => (
                  <SelectItem key={m.id} value={m.id} className={`text-[10px] cursor-pointer ${m.color}`}>
                    {m.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <button onClick={() => setSidebarOpen(true)} disabled={isLoading} className="tap-target text-gray-400 hover:text-gray-200 transition p-1 rounded-full hover:bg-surface-2" title="History">
              <MessageSquare className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </button>
            <button onClick={handleClear} disabled={isLoading} className="tap-target text-gray-400 hover:text-gray-200 transition p-1 rounded-full hover:bg-surface-2" title="New Chat">
              <RefreshCw className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </button>
            {onClose && (
              <button onClick={onClose} className="tap-target text-gray-400 hover:text-gray-200 transition p-1 rounded-full hover:bg-surface-2 ml-0.5" title="Close">
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </header>
      ) : (
        <header className="shrink-0 border-b border-line bg-gray-800/70 px-4 py-3 backdrop-blur-xl sm:px-6">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">

          {/* Left: title */}
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-yellow-500/25 bg-gradient-to-br from-yellow-500/20 to-yellow-500/5 shadow-elev-1">
              <SchemaMark className="h-4 w-4 text-accent-ink sm:h-5 sm:w-5" />
              <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full border-2 border-gray-800 bg-green-400" aria-hidden />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
            <h1 className="truncate text-sm font-semibold leading-tight tracking-tight text-gray-100 sm:text-base">Schema AI</h1>
                <span className="hidden rounded-full bg-green-500/10 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-green-400 xs:inline">Online</span>
              </div>
              <p className="hidden truncate text-[10px] text-gray-500 sm:block sm:text-xs">
                {activeConversation?.title || 'Research, context, and clear next steps'}
              </p>
            </div>
            {/* Current model badge */}
            <span className={`hidden rounded-full border border-line/60 bg-gray-700/70 px-2.5 py-1 text-[10px] font-semibold sm:inline ${currentModel?.color}`}>
              {currentModel?.name}
            </span>
          </div>

          {/* Right: controls */}
          {!chatOnly && (
            <div className="flex items-center gap-2 shrink-0">
              {/* Context mode: Auto keeps general questions fast while still
                  bringing in relevant market data when the question needs it. */}
              <Select
                value={contextMode}
                onValueChange={value => setContextMode(value as AnalystContextMode)}
                disabled={isLoading}
              >
                <SelectTrigger
                  aria-label="Context mode"
                  className="h-9 w-[76px] border-line-strong bg-gray-700 text-xs text-gray-300 sm:w-[108px]"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="border-gray-600 bg-gray-800">
                  {(Object.keys(CONTEXT_MODE_LABELS) as AnalystContextMode[]).map(mode => (
                    <SelectItem key={mode} value={mode} className="cursor-pointer text-xs">
                      Context: {CONTEXT_MODE_LABELS[mode]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {/* Model selector */}
              <Select value={selectedModel} onValueChange={setSelectedModel} disabled={isLoading}>
                <SelectTrigger className="h-9 w-[112px] border-line-strong bg-gray-700 text-xs text-gray-100 xs:w-[130px] sm:w-[160px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-gray-800 border-gray-600">
                  {MODELS.map(m => (
                    <SelectItem key={m.id} value={m.id} className={`text-xs cursor-pointer ${m.color}`}>
                      {m.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {/* New chat */}
              {messages.length > 0 && (
                  <button
                    onClick={handleClear}
                    disabled={isLoading}
                  className="hidden items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-medium text-gray-400 transition hover:bg-gray-700/50 hover:text-accent-ink sm:flex"
                  title="New chat"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span className="hidden xl:inline">New chat</span>
                </button>
              )}

              {/* Mobile sidebar toggle */}
              <button
                onClick={() => setSidebarOpen(v => !v)}
                className="rounded-lg p-2 text-gray-400 transition hover:bg-gray-700/60 hover:text-gray-200 lg:hidden"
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

      {/* ── Body ── */}
      <div className="flex-1 flex overflow-hidden relative">

        {/* ── Chat column ── */}
        <div className="flex-1 flex flex-col overflow-hidden min-w-0">

          {/* Messages area */}
          <div
            ref={scrollPaneRef}
            onScroll={handleTranscriptScroll}
            className="relative flex-1 space-y-4 overflow-y-auto px-3 py-4 sm:px-6 sm:py-6"
            role="log"
            aria-label="Schema conversation"
            aria-live="polite"
          >
            <div className="max-w-3xl mx-auto w-full space-y-4">

              {/* Empty state */}
              {messages.length === 0 && (
                <div className={`flex flex-col items-center justify-center h-full ${chatOnly ? 'py-6 sm:py-10' : 'gap-7 pt-8 sm:pt-14'}`}>
                  {chatOnly && (
                    <div className="flex flex-col items-center justify-center text-center px-3 py-4 sm:py-6 max-w-sm mx-auto w-full">
                      <div className="relative mb-2.5 flex h-11 w-11 sm:h-13 sm:w-13 items-center justify-center rounded-2xl border border-yellow-500/25 bg-gradient-to-br from-yellow-500/20 to-surface-2 shadow-md">
                        <SchemaMark className="h-5 w-5 sm:h-6 sm:w-6 text-accent-ink" />
                        <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full border border-gray-900 bg-green-400" />
                      </div>
                      <h3 className="text-xs sm:text-sm font-bold text-gray-100">
                        {activeSymbol ? `Schema AI · ${activeSymbol}` : 'Schema AI Market Intelligence'}
                      </h3>
                      <p className="mt-1 text-[10px] sm:text-xs text-zinc-400 leading-relaxed max-w-xs">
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
                            className="rounded-full border border-hairline bg-surface-2/80 px-2.5 py-1 text-[10px] font-medium text-zinc-300 transition-all hover:border-yellow-500/50 hover:bg-surface-3 hover:text-accent-ink active:scale-95"
                          >
                            {chip}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {!chatOnly && (
                    <div className="flex flex-col items-center gap-3 text-center">
                      <div className="relative flex items-center justify-center rounded-2xl border border-yellow-500/25 bg-gradient-to-br from-yellow-500/20 via-yellow-500/10 to-gray-800/70 shadow-elev-2 h-16 w-16 sm:h-20 sm:w-20">
                        <SchemaMark className="text-accent-ink h-8 w-8 sm:h-10 sm:w-10" />
                        <span className="absolute -bottom-1.5 rounded-full border border-gray-900 bg-green-500/15 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-green-400">Ready</span>
                      </div>
                      <div>
                        <p className="font-semibold tracking-tight text-gray-100 text-base sm:text-lg">What are we researching?</p>
                        <p className="mx-auto mt-1.5 max-w-sm text-xs leading-relaxed text-gray-500 sm:text-sm">
                          Ask about a ticker, market move, headline, or your watchlist. I&apos;ll bring the relevant context into the answer.
                        </p>
                      </div>
                    </div>
                  )}

                  {!chatOnly && (
                    <div className="grid w-full max-w-lg grid-cols-1 gap-2 sm:grid-cols-2">
                      <div className="rounded-xl border border-line/50 bg-gray-800/45 px-3 py-2.5">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-accent-ink">{contextLoading ? 'Loading context' : 'Context ready'}</p>
                        <p className="mt-1 text-xs text-gray-400">{contextLoading ? 'Fetching your latest market signals' : `${watchlist.length} watchlist ${watchlist.length === 1 ? 'symbol' : 'symbols'} · ${news.length} recent headlines`}</p>
                      </div>
                      <div className="rounded-xl border border-line/50 bg-gray-800/45 px-3 py-2.5">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-accent-ink">Best results</p>
                        <p className="mt-1 text-xs text-gray-400">Name a ticker and your time horizon</p>
                      </div>
                    </div>
                  )}

                  {/* Prompt chips */}
                  {!chatOnly && (
                    <div className="flex flex-wrap justify-center gap-2 max-w-lg">
                      {PROMPT_CHIPS.map(chip => (
                        <button
                          key={chip}
                          onClick={() => handleSend(chip)}
                          className="rounded-full border border-line bg-gray-800/70 font-medium text-gray-300 transition-all duration-200 hover:border-yellow-500/50 hover:bg-gray-700 hover:text-accent-ink px-3 py-1.5 text-xs"
                        >
                          {chip}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Messages */}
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
                      <div className={`mb-1 hidden shrink-0 items-center justify-center rounded-full border border-line bg-surface-2 sm:flex ${chatOnly ? 'h-6 w-6' : 'h-8 w-8'}`} aria-hidden>
                        <Bot className={`text-gray-300 ${chatOnly ? 'h-3 w-3' : 'h-4 w-4'}`} />
                      </div>
                    )}
                    <div className={`group relative max-w-[92%] sm:max-w-2xl ${
                      message.role === 'user'
                        ? (chatOnly
                           ? 'rounded-2xl bg-surface-2 px-3 py-2 text-gray-200'
                           : 'rounded-2xl rounded-br-md bg-yellow-500 px-4 py-3 font-medium text-gray-900 shadow-elev-1')
                        : (chatOnly
                           ? 'px-0 py-1 text-gray-300'
                           : 'rounded-2xl rounded-bl-md border border-line/70 bg-gray-800/90 px-4 py-3.5 text-gray-100 shadow-elev-1')
                    }`}>

                      {message.role === 'assistant' && !chatOnly && (
                        <div className="mb-2 flex items-center justify-between gap-4 text-[10px] font-semibold uppercase tracking-[0.14em] text-gray-500">
                          <span>Schema</span>
                          {mainContent && <CopyButton text={mainContent} />}
                        </div>
                      )}

                      {/* Thought block */}
                      {message.role === 'assistant' && thoughtContent && (
                        <ThoughtBlock content={thoughtContent} isStreaming={message.isStreaming} />
                      )}

                      {/* Main content */}
                      <div className={`prose prose-invert max-w-none break-words leading-relaxed ${message.role === 'user' ? (chatOnly ? 'text-[13px] text-right' : 'text-sm text-right') : (chatOnly ? 'text-[13px]' : 'text-sm')}`}>
                        <ReactMarkdown remarkPlugins={[remarkGfm]} components={message.role === 'user' && !chatOnly ? USER_MD_COMPONENTS : MD_COMPONENTS}>
                          {mainContent || (message.isStreaming ? 'Generating response…' : '')}
                        </ReactMarkdown>
                      </div>
                    </div>
                  </div>
                );
              })}

              {/* Loading indicator */}
              {isLoading && (
                <div className="flex items-end gap-2.5">
                  <div className="mb-1 hidden h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-yellow-500/20 bg-yellow-500/10 sm:flex" aria-hidden>
                    <Bot className="h-4 w-4 text-accent-ink" />
                  </div>
                  <div className="flex items-center gap-3 rounded-2xl rounded-bl-md border border-line/70 bg-gray-800/90 px-4 py-3.5 shadow-elev-1">
                    <Spinner className="h-4 w-4 text-accent-ink" />
                    <span className="text-xs text-gray-400">
                      {analysisStatus === 'preparing-context'
                        ? 'Preparing relevant context…'
                        : analysisStatus === 'writing'
                          ? 'Writing response…'
                          : 'Analyzing…'}
                    </span>
                  </div>
                </div>
              )}

            </div>
            {showScrollToLatest && (
              <button
                onClick={handleJumpToLatest}
                className="sticky bottom-4 left-full z-10 ml-auto flex items-center gap-1.5 rounded-full border border-line-strong bg-gray-800/95 px-3 py-2 text-xs font-semibold text-gray-200 shadow-elev-2 backdrop-blur transition hover:border-yellow-500/50 hover:text-accent-ink"
                aria-label="Jump to latest message"
              >
                <ArrowDown className="h-3.5 w-3.5" />
                Latest
              </button>
            )}
          </div>

          {/* ── Input bar ── */}
          <div className={`shrink-0 ${chatOnly ? 'px-3 py-2 sm:px-4 sm:py-2.5 pb-safe' : 'border-t border-line bg-gray-800/75 backdrop-blur-xl px-3 py-3 pb-safe-4 sm:px-6 sm:py-4'}`}>
            <div className="max-w-3xl mx-auto space-y-1.5 sm:space-y-2">

              {/* Action row */}
              {messages.length > 0 && !isLoading && !chatOnly && (
                <div className="flex items-center gap-2 flex-wrap">
                  <Button
                    onClick={handleRegenerate}
                    disabled={isLoading}
                    variant="outline"
                    size="sm"
                    className="h-8 gap-1.5 border-line-strong bg-gray-700/60 text-xs text-gray-300 hover:bg-gray-600 hover:text-gray-100"
                  >
                    <RefreshCw className="w-3 h-3" />
                    Regenerate
                  </Button>
                  <button
                    onClick={handleClear}
                    className="flex items-center gap-1 text-xs text-gray-500 hover:text-accent-ink transition px-2 py-1 rounded hover:bg-gray-700/50 sm:hidden"
                  >
                    <Plus className="w-3 h-3" />New chat
                  </button>
                  {/* Mobile context toggle */}
                  <button
                    onClick={() => setSidebarOpen(v => !v)}
                    className="lg:hidden flex items-center gap-1 text-xs text-gray-500 hover:text-accent-ink transition px-2 py-1 rounded hover:bg-gray-700/50 ml-auto"
                  >
                    <Eye className="w-3 h-3" />Context
                  </button>
                </div>
              )}

              {/* Input row */}
              <div className={chatOnly
                ? 'rounded-full border border-line bg-surface-2 transition-colors focus-within:border-gray-500 focus-within:ring-1 focus-within:ring-gray-500/50 p-1 flex items-center shadow-sm'
                : 'rounded-2xl border border-line-strong bg-gray-700/50 shadow-elev-1 transition-colors focus-within:border-yellow-500/50 focus-within:ring-1 focus-within:ring-yellow-500/20 p-1.5'}>
                <div className={`flex w-full ${chatOnly ? 'items-center gap-1.5' : 'items-end gap-2'}`}>
                <textarea
                  ref={inputRef}
                  rows={1}
                  value={input}
                  onChange={handleInputChange}
                  onKeyDown={e => {
                    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); }
                  }}
                  placeholder={chatOnly ? "Message Schema..." : "Ask Schema a market question…"}
                  disabled={isLoading}
                  aria-label="Ask Schema"
                  className={`flex-1 resize-none overflow-y-auto bg-transparent leading-relaxed text-gray-100 placeholder-gray-500 focus:outline-none disabled:opacity-50 ${chatOnly ? 'max-h-[80px] min-h-[18px] px-2.5 py-1 text-xs' : 'max-h-[140px] min-h-10 px-3 py-2.5 text-sm'}`}
                  style={{ height: 'auto' }}
                />
                <Button
                  onClick={isLoading ? handleStop : () => handleSend()}
                  disabled={!isLoading && !input.trim()}
                  className={chatOnly
                    ? `shrink-0 rounded-full bg-gray-400 hover:bg-gray-300 text-gray-900 h-6 w-6 sm:h-7 sm:w-7 p-0 flex items-center justify-center ${!isLoading && !input.trim() ? 'opacity-50' : ''}`
                    : isLoading
                      ? `shrink-0 gap-1.5 rounded-xl border border-red-500/30 bg-red-500/15 font-semibold text-red-300 hover:bg-red-500/25 h-10 px-3 sm:px-4`
                      : `shrink-0 gap-1.5 rounded-xl bg-yellow-500 font-semibold text-gray-900 hover:bg-yellow-400 h-10 px-3 sm:px-5`}
                  aria-label={isLoading ? 'Stop generating response' : 'Send message'}
                >
                  {isLoading ? <CircleStop className={chatOnly ? "h-3 w-3 sm:h-3.5 sm:w-3.5" : "h-4 w-4"} /> : <Send className={chatOnly ? "h-3 w-3 sm:h-3.5 sm:w-3.5 ml-0.5" : "h-4 w-4"} />}
                  {!chatOnly && <span className="hidden sm:inline text-sm">{isLoading ? 'Stop' : 'Send'}</span>}
                </Button>
                </div>
              </div>

              {chatOnly && (
                <p className="text-center text-[8.5px] sm:text-[9px] text-zinc-500 mt-1 line-clamp-1">
                  Schema can make mistakes. Verify important information.
                </p>
              )}
              {!chatOnly && (
                <p className="text-center text-[10px] text-gray-500">
                  <span className="hidden sm:inline">Press </span><kbd className="rounded bg-gray-700 px-1 py-0.5 text-[9px] text-gray-400">Enter</kbd><span className="hidden sm:inline"> to send · </span><span className="sm:hidden"> send · </span><kbd className="rounded bg-gray-700 px-1 py-0.5 text-[9px] text-gray-400">Shift+Enter</kbd> for new line
                  <span className="ml-2 text-gray-600">Context {CONTEXT_MODE_LABELS[contextMode].toLowerCase()} · Informational only</span>
                </p>
              )}
            </div>
          </div>
        </div>

        {/* ── Desktop sidebar ── */}
        {!chatOnly && (
          <aside className="hidden lg:flex w-72 xl:w-80 border-l border-line bg-gray-800/50 flex-col overflow-hidden shrink-0">
            {sidebarContent}
          </aside>
        )}

        {/* ── Mobile sidebar drawer (overlay) ──
            Absolute inside this pane rather than fixed to the viewport, so it
            can't be offset wrongly when the app header height changes between
            breakpoints (it was hardcoded to `top-16` at every size). */}
        {sidebarOpen && (
          <>
            <div
              className="absolute inset-0 z-40 bg-black/60"
              onClick={() => setSidebarOpen(false)}
              aria-hidden
            />
            <aside
              className={`absolute inset-y-0 right-0 z-50 flex w-full max-w-[380px] flex-col overflow-hidden border-l border-line bg-gray-800 shadow-2xl ${chatOnly ? '' : 'lg:hidden'}`}
              aria-label="Market context"
            >
              {sidebarContent}
            </aside>
          </>
        )}
      </div>
    </div>
  );
};

export default AIAnalyst;
