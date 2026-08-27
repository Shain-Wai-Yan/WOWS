'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { getWatchlistItems } from '@/lib/actions/watchlist.actions';
import { getNews } from '@/lib/actions/finnhub.actions';
import {
  listConversations,
  loadConversation,
  saveConversation,
  deleteConversation,
  type ConversationSummary,
} from '@/lib/actions/conversations.actions';
import { Spinner } from '@/components/ui/spinner';
import { toast } from 'sonner';
import {
  TrendingUp, RefreshCw, Send, Newspaper, Eye,
  PanelRightOpen, PanelRightClose, X, Copy, Check,
  ChevronDown, ChevronUp, Sparkles, ExternalLink,
  MessageSquare, Plus, Trash2,
} from 'lucide-react';

// ─────────────────────────────────────────
// Constants
// ─────────────────────────────────────────
const MODELS = [
  { id: 'gemini-lite',  name: 'Gemini 2.5 Lite', color: 'text-green-400'  },
  { id: 'gemini-pro',   name: 'Gemini 3 Flash',   color: 'text-blue-400'   },
  { id: 'groq',         name: 'GPT OSS 120b',      color: 'text-orange-400' },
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
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <button
      onClick={handleCopy}
      className="p-1 rounded text-gray-500 hover:text-gray-300 transition opacity-0 group-hover:opacity-100"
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
  a:          ({ children, ...p }) => <a {...p} target="_blank" className="text-blue-400 hover:text-blue-300 underline transition">{children}</a>,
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

// ─────────────────────────────────────────
// Main AIAnalyst Component
// ─────────────────────────────────────────
const AIAnalyst = () => {
  const [input,          setInput         ] = useState('');
  const [selectedModel,  setSelectedModel ] = useState(MODELS[0].id);
  const [messages,       setMessages      ] = useState<Message[]>([]);
  const [isLoading,      setIsLoading     ] = useState(false);
  const [watchlist,      setWatchlist     ] = useState<WatchlistItem[]>([]);
  const [news,           setNews          ] = useState<NewsArticle[]>([]);
  const [contextLoading, setContextLoading] = useState(true);
  const [useContext,     setUseContext    ] = useState(true);
  const [sidebarOpen,    setSidebarOpen   ] = useState(false); // mobile sidebar toggle
  const [conversations,  setConversations ] = useState<ConversationSummary[]>([]);
  const [activeId,       setActiveId      ] = useState<string | null>(null);

  const scrollPaneRef  = useRef<HTMLDivElement>(null);
  const inputRef       = useRef<HTMLTextAreaElement>(null);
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
        const [wl, nd, convos] = await Promise.all([
          getWatchlistItems(),
          getNews([]).catch(() => []),
          listConversations().catch(() => [] as ConversationSummary[]),
        ]);
        setWatchlist(wl as WatchlistItem[]);
        setNews((nd || []).slice(0, 8) as NewsArticle[]);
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
  }, [messages]);

  useEffect(() => { inputRef.current?.focus(); }, []);

  // Scrolling up to re-read something is a decision to stop following. Without
  // this the next token would yank the reader straight back down.
  const handleTranscriptScroll = () => {
    const pane = scrollPaneRef.current;
    if (!pane) return;
    const distanceFromBottom = pane.scrollHeight - pane.scrollTop - pane.clientHeight;
    stickToBottomRef.current = distanceFromBottom <= STICK_TO_BOTTOM_PX;
  };

  // Auto-grow textarea
  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInput(e.target.value);
    e.target.style.height = 'auto';
    e.target.style.height = Math.min(e.target.scrollHeight, 140) + 'px';
  };

  // ── Stream helper (shared by send + regenerate) ──
  const streamResponse = useCallback(async (msgs: Message[]) => {
    let clientAnalytics = null;
    if (useContext && typeof window !== 'undefined') {
      try {
        const cached = window.localStorage.getItem('portfolio_analytics_cache');
        if (cached) clientAnalytics = JSON.parse(cached);
      } catch (e) {
        console.warn('Failed to read portfolio analytics from cache', e);
      }
    }

    const response = await fetch('/api/ai-analyst', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages: msgs.map(m => ({ role: m.role, content: m.content })),
        model: selectedModel,
        includeContext: useContext,
        clientAnalytics
      }),
    });
    if (!response.ok) {
      // The route is gated now, and a session can expire mid-conversation —
      // changing your password elsewhere revokes this one. Without naming it,
      // the catch below just deletes the message you typed and says nothing.
      if (response.status === 401) {
        toast.error('Your session has expired. Sign in again to keep chatting.');
      } else {
        toast.error('The analyst is unavailable right now. Please try again.');
      }
      throw new Error(`API error ${response.status}`);
    }

    const assistantMsg: Message = {
      id: Date.now().toString(),
      role: 'assistant',
      content: '',
      thought: '',
      isStreaming: true,
    };
    setMessages(prev => [...prev, assistantMsg]);

    const reader  = response.body?.getReader();
    if (!reader) throw new Error('No stream');
    const decoder = new TextDecoder();
    let fullContent = '', fullThought = '', buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      while (true) {
        const ts = buffer.indexOf('[THOUGHT]');
        if (ts === -1) break;
        const te = buffer.indexOf('[/THOUGHT]');
        if (te === -1) break;
        fullThought += buffer.substring(ts + 9, te);
        buffer = buffer.substring(te + 10);
      }

      fullContent += buffer;
      buffer = '';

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

    setMessages(prev => {
      const u = [...prev];
      if (u[u.length - 1]?.role === 'assistant') u[u.length - 1].isStreaming = false;
      return u;
    });

    // Returned rather than read back out of state. The loop above mutates the
    // last message object in place inside a setState updater, so anything that
    // reads it afterwards depends on that quirk holding — and persistence is
    // the one caller that must not.
    return { content: fullContent, thought: fullThought };
  }, [selectedModel, useContext]);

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
    } catch {
      setMessages(prev => prev.slice(0, -1));
    } finally {
      setIsLoading(false);
      inputRef.current?.focus();
    }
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
    catch (e) { console.error(e); }
    finally { setIsLoading(false); }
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
  const sidebarContent = (
    <div className="flex flex-col h-full overflow-hidden">
      <div className="flex items-center justify-between px-4 py-3 border-b border-line shrink-0">
        <h2 className="text-sm font-semibold text-gray-200">Market Context</h2>
        {/* close button — mobile only */}
        <button
          onClick={() => setSidebarOpen(false)}
          className="lg:hidden p-1 rounded text-gray-500 hover:text-gray-300 transition"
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
          <TabsList className="w-full bg-gray-700/50 border-b border-line rounded-none h-10 shrink-0">
            <TabsTrigger value="watchlist" className="flex-1 text-xs">
              <Eye className="w-3 h-3 mr-1" />Watchlist
            </TabsTrigger>
            <TabsTrigger value="news" className="flex-1 text-xs">
              <Newspaper className="w-3 h-3 mr-1" />News
            </TabsTrigger>
            <TabsTrigger value="chats" className="flex-1 text-xs">
              <MessageSquare className="w-3 h-3 mr-1" />Chats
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
                  Chats are saved automatically once the analyst replies.
                </span>
              </div>
            ) : (
              conversations.map(c => (
                <div
                  key={c.id}
                  className={`group flex items-center gap-1 rounded-lg border transition ${
                    c.id === activeId
                      ? 'border-yellow-500/40 bg-yellow-500/10'
                      : 'border-transparent hover:border-line/60 hover:bg-gray-700/40'
                  }`}
                >
                  <button
                    onClick={() => handleLoadConversation(c.id)}
                    disabled={isLoading}
                    className="min-w-0 flex-1 px-3 py-2 text-left disabled:opacity-50"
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
                  className="w-full text-left bg-gray-700/30 rounded-lg px-3 py-3 border border-line/50 hover:border-yellow-500/40 hover:bg-gray-700/60 transition group"
                  title="Tap to analyze this stock"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-accent-ink group-hover:text-accent-ink leading-tight">{item.symbol}</p>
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
                  className="flex items-start gap-2 bg-gray-700/30 rounded-lg px-3 py-3 border border-line/50 hover:border-yellow-500/40 hover:bg-gray-700/50 transition group"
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
    <div className="h-below-header flex flex-col overflow-hidden bg-gray-900 text-gray-100">

      {/* ── Top Header ── */}
      <header className="shrink-0 border-b border-line bg-gray-800/60 backdrop-blur-sm px-4 sm:px-6 py-3">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">

          {/* Left: title */}
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-1.5 bg-yellow-500/10 rounded-lg shrink-0">
              <TrendingUp className="w-4 h-4 sm:w-5 sm:h-5 text-accent-ink" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-semibold text-gray-100 leading-tight">Market Analyst</h1>
              <p className="text-[10px] sm:text-xs text-gray-500 truncate hidden sm:block">AI-powered stock insights</p>
            </div>
            {/* Current model badge */}
            <span className={`hidden sm:inline text-[10px] font-semibold px-2 py-0.5 rounded-full bg-gray-700/70 ${currentModel?.color}`}>
              {currentModel?.name}
            </span>
          </div>

          {/* Right: controls */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Use Context toggle */}
            <label className="hidden sm:flex items-center gap-1.5 text-xs text-gray-400 cursor-pointer hover:text-gray-300 transition px-2 py-1.5 rounded hover:bg-gray-700/50 select-none">
              <input
                type="checkbox"
                checked={useContext}
                onChange={e => setUseContext(e.target.checked)}
                disabled={isLoading}
                className="w-3.5 h-3.5 rounded border-gray-600 bg-gray-700 cursor-pointer accent-yellow-500"
              />
              <span>Context</span>
            </label>

            {/* Model selector */}
            <Select value={selectedModel} onValueChange={setSelectedModel} disabled={isLoading}>
              <SelectTrigger className="w-[130px] sm:w-[160px] bg-gray-700 border-gray-600 text-gray-100 text-xs h-8">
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

            {/* New chat. Was "Clear", in red, and destroyed the conversation.
                Now the transcript is already saved, so this starts a fresh one
                and the old thread stays in the sidebar — which is why it is no
                longer styled as a destructive action. */}
            {messages.length > 0 && (
              <button
                onClick={handleClear}
                disabled={isLoading}
                className="hidden sm:flex items-center gap-1 text-xs text-gray-500 hover:text-accent-ink transition px-2 py-1.5 rounded hover:bg-gray-700/50"
                title="New chat"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            )}

            {/* Mobile sidebar toggle */}
            <button
              onClick={() => setSidebarOpen(v => !v)}
              className="lg:hidden p-1.5 rounded-lg text-gray-400 hover:text-gray-200 hover:bg-gray-700/60 transition"
              title="Market context"
            >
              {sidebarOpen ? <PanelRightClose className="w-4 h-4" /> : <PanelRightOpen className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* ── Body ── */}
      <div className="flex-1 flex overflow-hidden relative">

        {/* ── Chat column ── */}
        <div className="flex-1 flex flex-col overflow-hidden min-w-0">

          {/* Messages area */}
          <div
            ref={scrollPaneRef}
            onScroll={handleTranscriptScroll}
            className="flex-1 overflow-y-auto px-3 sm:px-6 py-4 sm:py-6 space-y-4"
          >
            <div className="max-w-3xl mx-auto w-full space-y-4">

              {/* Empty state */}
              {messages.length === 0 && (
                <div className="flex flex-col items-center gap-6 pt-8 sm:pt-16">
                  <div className="flex flex-col items-center gap-3 text-center">
                    <div className="p-4 bg-gray-800/80 rounded-2xl border border-line/50">
                      <Sparkles className="w-10 h-10 sm:w-12 sm:h-12 text-accent-ink" />
                    </div>
                    <div>
                      <p className="text-base sm:text-lg font-semibold text-gray-200">Start analyzing markets</p>
                      <p className="text-xs sm:text-sm text-gray-500 mt-1 max-w-xs">
                        Ask about stocks, news, or your watchlist for AI-powered insights
                      </p>
                    </div>
                  </div>

                  {/* Prompt chips */}
                  <div className="flex flex-wrap justify-center gap-2 max-w-lg">
                    {PROMPT_CHIPS.map(chip => (
                      <button
                        key={chip}
                        onClick={() => handleSend(chip)}
                        className="px-3 py-1.5 text-xs font-medium bg-gray-800/70 hover:bg-gray-700 border border-line hover:border-yellow-500/50 text-gray-300 hover:text-accent-ink rounded-full transition-all duration-200"
                      >
                        {chip}
                      </button>
                    ))}
                  </div>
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
                    className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div className={`group relative max-w-[88%] sm:max-w-2xl rounded-2xl px-4 py-3 ${
                      message.role === 'user'
                        ? 'bg-yellow-500 text-gray-900 font-medium rounded-br-sm'
                        : 'bg-gray-800 text-gray-100 border border-line/60 rounded-bl-sm'
                    }`}>

                      {/* Copy button (assistant only) */}
                      {message.role === 'assistant' && mainContent && (
                        <div className="absolute -top-2 right-2">
                          <CopyButton text={mainContent} />
                        </div>
                      )}

                      {/* Thought block */}
                      {message.role === 'assistant' && thoughtContent && (
                        <ThoughtBlock content={thoughtContent} isStreaming={message.isStreaming} />
                      )}

                      {/* Main content */}
                      <div className="prose prose-invert max-w-none text-sm break-words leading-relaxed">
                        <ReactMarkdown remarkPlugins={[remarkGfm]} components={MD_COMPONENTS}>
                          {mainContent || (message.isStreaming ? 'Generating response…' : '')}
                        </ReactMarkdown>
                      </div>
                    </div>
                  </div>
                );
              })}

              {/* Loading indicator */}
              {isLoading && (
                <div className="flex justify-start">
                  <div className="bg-gray-800 border border-line rounded-2xl rounded-bl-sm px-4 py-3 flex items-center gap-2">
                    <Spinner className="w-4 h-4 text-accent-ink" />
                    <span className="text-xs text-gray-400">Analyzing…</span>
                  </div>
                </div>
              )}

            </div>
          </div>

          {/* ── Input bar ── */}
          <div className="shrink-0 border-t border-line bg-gray-800/60 px-3 py-3 pb-safe-4 backdrop-blur-sm sm:px-6 sm:py-4">
            <div className="max-w-3xl mx-auto space-y-2">

              {/* Action row */}
              {messages.length > 0 && !isLoading && (
                <div className="flex items-center gap-2 flex-wrap">
                  <Button
                    onClick={handleRegenerate}
                    disabled={isLoading}
                    variant="outline"
                    size="sm"
                    className="gap-1.5 text-xs h-7 bg-gray-700/60 border-gray-600 text-gray-300 hover:bg-gray-600 hover:text-gray-100"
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
                  {/* Mobile context toggle */}
                  <label className="sm:hidden flex items-center gap-1.5 text-xs text-gray-400 cursor-pointer ml-2 select-none">
                    <input
                      type="checkbox"
                      checked={useContext}
                      onChange={e => setUseContext(e.target.checked)}
                      disabled={isLoading}
                      className="w-3.5 h-3.5 rounded border-gray-600 bg-gray-700 cursor-pointer accent-yellow-500"
                    />
                    Use context
                  </label>
                </div>
              )}

              {/* Input row */}
              <div className="flex gap-2 items-end">
                <textarea
                  ref={inputRef}
                  rows={1}
                  value={input}
                  onChange={handleInputChange}
                  onKeyDown={e => {
                    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); }
                  }}
                  placeholder="Ask about markets, stocks, or your portfolio…"
                  disabled={isLoading}
                  className="flex-1 resize-none bg-gray-700 border border-gray-600 rounded-xl px-4 py-2.5 text-sm text-gray-100 placeholder-gray-500 focus:outline-none focus:border-yellow-500 focus:ring-1 focus:ring-yellow-500/40 transition disabled:opacity-50 leading-relaxed max-h-[140px] overflow-y-auto"
                  style={{ height: 'auto' }}
                />
                <Button
                  onClick={() => handleSend()}
                  disabled={!input.trim() || isLoading}
                  className="bg-yellow-500 hover:bg-yellow-400 text-gray-900 font-semibold rounded-xl px-3 sm:px-5 h-10 gap-1.5 shrink-0"
                >
                  <Send className="w-4 h-4" />
                  <span className="hidden sm:inline text-sm">Send</span>
                </Button>
              </div>

              <p className="text-[10px] text-gray-500 text-center">
                Press <kbd className="px-1 py-0.5 bg-gray-700 rounded text-gray-400 text-[9px]">Enter</kbd> to send · <kbd className="px-1 py-0.5 bg-gray-700 rounded text-gray-400 text-[9px]">Shift+Enter</kbd> for new line
              </p>
            </div>
          </div>
        </div>

        {/* ── Desktop sidebar ── */}
        <aside className="hidden lg:flex w-72 xl:w-80 border-l border-line bg-gray-800/50 flex-col overflow-hidden shrink-0">
          {sidebarContent}
        </aside>

        {/* ── Mobile sidebar drawer (overlay) ──
            Absolute inside this pane rather than fixed to the viewport, so it
            can't be offset wrongly when the app header height changes between
            breakpoints (it was hardcoded to `top-16` at every size). */}
        {sidebarOpen && (
          <>
            <div
              className="absolute inset-0 z-40 bg-black/60 lg:hidden"
              onClick={() => setSidebarOpen(false)}
              aria-hidden
            />
            <aside
              className="absolute inset-y-0 right-0 z-50 flex w-full max-w-[380px] flex-col overflow-hidden border-l border-line bg-gray-800 shadow-2xl lg:hidden"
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
