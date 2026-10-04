"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Bot, BookOpen, ChevronDown, Clock3, Copy, Download, List, Share2 } from "lucide-react";
import { toast } from "sonner";
import SymbolLogo from "@/components/SymbolLogo";
import { fmtUSD, fmtQty, pnlColor } from "@/components/trade/format";
import { Button } from "@/components/ui/button";
import { getTradeHistory } from "@/lib/actions/paperTrading.actions";
import { buildPositionEpisodes, type PositionEpisode } from "@/lib/paper-trading/episodes";
import type { TradeDTO } from "@/lib/paper-trading/types";
import { getTradeReview, saveTradeReview } from "@/lib/actions/tradeReview.actions";
import TradeReviewCard from "@/components/trade/TradeReviewCard";

export interface TradeReview {
  episodeVersion: string;
  promptVersion: string;
  model: string;
  content: string;
  createdAt: string;
}

const PROMPT_VERSION = "trade-review-v1";
const REVIEW_MODEL = "gemini-3.5-flash-lite";

function duration(ms: number) {
  const hours = Math.max(0, Math.round(ms / 3_600_000));
  return hours < 24 ? `${hours}h` : `${Math.round(hours / 24)}d`;
}

function episodeDate(value: string) {
  return new Date(value).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function fillDate(value: string) {
  const date = new Date(value);
  return `${date.toLocaleDateString(undefined, { month: "short", day: "numeric" })}, ${date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}`;
}

function reviewPrompt(episode: PositionEpisode) {
  return `Review this closed paper-trading episode as a concise trading coach. Use only the structured facts below. Return exactly these Markdown sections: ### Strengths, ### Mistakes, ### Missing Information, and ### One Next-Step Habit. Explicitly identify missing information. Never claim an indicator was used, that a stop was followed, or that an event caused the result unless the facts say so.\n\n${JSON.stringify(episode, null, 2)}`;
}

async function renderShareCard(episode: PositionEpisode): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 630;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is unavailable");
  const positive = episode.realizedPnlUsd >= 0;
  const gradient = ctx.createLinearGradient(0, 0, 1200, 630);
  gradient.addColorStop(0, "#09090b");
  gradient.addColorStop(1, positive ? "#052e24" : "#3f0b16");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 1200, 630);
  ctx.strokeStyle = "#facc15";
  ctx.lineWidth = 6;
  ctx.strokeRect(28, 28, 1144, 574);
  ctx.fillStyle = "#facc15";
  ctx.font = "700 28px system-ui";
  ctx.fillText("WOWS · PAPER TRADING", 80, 105);
  ctx.fillStyle = "#ffffff";
  ctx.font = "800 70px system-ui";
  ctx.fillText(`${episode.symbol} ${episode.direction.toUpperCase()}`, 80, 210);
  ctx.fillStyle = positive ? "#34d399" : "#fb7185";
  ctx.font = "800 100px system-ui";
  ctx.fillText(`${positive ? "+" : ""}${fmtUSD(episode.realizedPnlUsd)}`, 80, 345);
  ctx.fillStyle = "#d4d4d8";
  ctx.font = "500 30px system-ui";
  const r = episode.rMultiple == null ? "Risk plan unavailable" : `${episode.rMultiple.toFixed(2)}R`;
  ctx.fillText(`${r}  ·  ${duration(episode.durationMs)}  ·  ${episode.tradeIds.length} fills`, 80, 420);
  ctx.fillStyle = "#a1a1aa";
  ctx.font = "500 24px system-ui";
  ctx.fillText(`Closed ${new Date(episode.closedAt).toLocaleDateString()} · Simulated result`, 80, 500);
  return await new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("Could not render card")), "image/png"));
}

function EpisodeActions({ episode }: { episode: PositionEpisode }) {
  const [review, setReview] = useState<TradeReview | null>(null);
  const [loading, setLoading] = useState(false);
  const [streamingText, setStreamingText] = useState<string | null>(null);
  const analysisControllerRef = useRef<AbortController | null>(null);
  const cacheKey = `wows:trade-review:${episode.version}:${PROMPT_VERSION}:${REVIEW_MODEL}`;

  useEffect(() => {
    let active = true;
    void getTradeReview(episode.version, PROMPT_VERSION, REVIEW_MODEL).then(stored => { if (active && stored) setReview(stored); });
    try {
      const cached = localStorage.getItem(cacheKey);
      if (active && cached) setReview(JSON.parse(cached) as TradeReview);
    } catch { /* optional cache */ }
    return () => { active = false; };
  }, [cacheKey, episode.version]);

  useEffect(() => () => {
    const controller = analysisControllerRef.current;
    analysisControllerRef.current = null;
    controller?.abort();
  }, []);

  const analyze = async (force = false) => {
    if ((review && !force) || loading) return;
    setLoading(true);
    setStreamingText("");
    analysisControllerRef.current?.abort();
    const controller = new AbortController();
    analysisControllerRef.current = controller;
    try {
      const response = await fetch("/api/ai-analyst", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: REVIEW_MODEL, contextMode: "off", messages: [{ role: "user", content: reviewPrompt(episode) }] }),
        signal: controller.signal,
      });
      if (!response.ok || !response.body) throw new Error("Review provider unavailable");
      const actualModel = response.headers.get("X-AI-Model") || REVIEW_MODEL;
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let rawAccumulated = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        rawAccumulated += decoder.decode(value, { stream: true });
        const cleaned = rawAccumulated.replace(/\[THOUGHT\][\s\S]*?\[\/THOUGHT\]/g, "").replace(/\[THOUGHT\][\s\S]*$/g, "").trim();
        setStreamingText(cleaned);
      }
      const finalContent = (rawAccumulated + decoder.decode()).replace(/\[THOUGHT\][\s\S]*?\[\/THOUGHT\]/g, "").trim();
      const next: TradeReview = {
        episodeVersion: episode.version,
        promptVersion: PROMPT_VERSION,
        model: actualModel,
        content: finalContent,
        createdAt: new Date().toISOString(),
      };
      setReview(next);
      setStreamingText(null);
      const saved = await saveTradeReview(next);
      if (!saved.success) toast.warning("Review generated, but cloud caching failed.");
      try { localStorage.setItem(cacheKey, JSON.stringify(next)); } catch { /* optional cache */ }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) {
        toast.error(error instanceof Error ? error.message : "Could not analyze this trade");
      }
    } finally {
      if (analysisControllerRef.current === controller) {
        analysisControllerRef.current = null;
        setLoading(false);
        setStreamingText(null);
      }
    }
  };

  const share = async (copy: boolean) => {
    try {
      const blob = await renderShareCard(episode);
      if (copy && navigator.clipboard && typeof ClipboardItem !== "undefined") {
        await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
        toast.success("P&L card copied");
        return;
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `WOWS-paper-${episode.symbol}-${episode.closedAt.slice(0, 10)}.png`;
      link.click();
      URL.revokeObjectURL(url);
    } catch { toast.error("Could not create the P&L card"); }
  };

  return (
    <div className="mt-3 border-t border-hairline pt-3">
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="outline"
          className="h-8 rounded-lg bg-surface-1 px-3 text-[10px]"
          onClick={() => void analyze(false)}
          disabled={loading}
        >
          <Bot className="mr-1 h-3 w-3 text-amber-500" />
          {loading ? "Analyzing…" : review ? "Reviewed" : "Analyze with AI"}
        </Button>
        <Button size="sm" variant="outline" className="h-8 rounded-lg bg-surface-1 px-3 text-[10px]" onClick={() => void share(false)}>
          <Download className="mr-1 h-3 w-3" />Save card
        </Button>
        <Button size="sm" variant="outline" className="h-8 rounded-lg bg-surface-1 px-3 text-[10px]" onClick={() => void share(true)}>
          <Copy className="mr-1 h-3 w-3" />Copy image
        </Button>
      </div>

      {streamingText !== null && (
        <TradeReviewCard
          content={streamingText || "Analyzing trade execution and risk plan…"}
          model={REVIEW_MODEL}
          isStreaming={true}
        />
      )}

      {streamingText === null && review && (
        <TradeReviewCard
          content={review.content}
          model={review.model}
          createdAt={review.createdAt}
          onRegenerate={() => void analyze(true)}
        />
      )}
    </div>
  );
}

function EpisodeCard({ episode }: { episode: PositionEpisode }) {
  const positive = episode.realizedPnlUsd >= 0;
  const directionColor = episode.direction === "long"
    ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
    : "border-rose-500/20 bg-rose-500/10 text-rose-600 dark:text-rose-400";

  return (
    <details className="group overflow-hidden border-b border-hairline bg-surface-1 last:border-b-0 open:bg-surface-2/25">
      <summary className="grid min-h-16 cursor-pointer list-none grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-3 py-2.5 transition-colors hover:bg-surface-2/55 [&::-webkit-details-marker]:hidden sm:grid-cols-[minmax(180px,1.2fr)_minmax(210px,1fr)_minmax(120px,.7fr)_18px] sm:px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <SymbolLogo symbol={episode.symbol} size="sm" circular className="h-8 w-8 shrink-0" />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="truncate font-mono text-xs font-bold text-text-primary">{episode.symbol}</h3>
              <span className={`rounded border px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-[0.08em] ${directionColor}`}>
                {episode.direction}
              </span>
            </div>
            <div className="mt-1 flex items-center gap-1 text-[9px] text-text-muted">
              <Clock3 className="h-2.5 w-2.5" />{episodeDate(episode.closedAt)}
            </div>
          </div>
        </div>

        <div className="hidden items-center gap-5 text-[9px] text-text-muted sm:flex">
          <span><strong className="block font-mono text-[11px] text-text-secondary">{episode.averageEntryNative.toFixed(2)} → {episode.averageExitNative.toFixed(2)}</strong>Entry → exit</span>
          <span><strong className="block font-mono text-[11px] text-text-secondary">{duration(episode.durationMs)}</strong>{episode.tradeIds.length} fills</span>
        </div>

        <div className="text-right">
          <div className={`font-mono text-sm font-bold ${pnlColor(episode.realizedPnlUsd)}`}>
            {positive ? "+" : ""}{fmtUSD(episode.realizedPnlUsd)}
          </div>
          <div className="mt-0.5 text-[9px] text-text-muted">
            {episode.rMultiple == null ? "R unavailable" : `${episode.rMultiple.toFixed(2)}R`}
          </div>
        </div>
        <ChevronDown className="hidden h-4 w-4 text-text-muted transition-transform group-open:rotate-180 sm:block" />
      </summary>

      <div className="border-t border-hairline px-3 pb-3 pt-3 sm:px-4 sm:pb-4">
        <div className="grid grid-cols-2 overflow-hidden rounded-lg border border-hairline bg-surface-1 sm:grid-cols-4">
          <div className="border-b border-r border-hairline px-2.5 py-2 sm:border-b-0"><div className="text-[8px] uppercase tracking-wider text-text-muted">Entry</div><div className="mt-0.5 font-mono text-[11px] font-semibold">{episode.averageEntryNative.toFixed(2)}</div></div>
          <div className="border-b border-hairline px-2.5 py-2 sm:border-b-0 sm:border-r"><div className="text-[8px] uppercase tracking-wider text-text-muted">Exit</div><div className="mt-0.5 flex items-center gap-1 font-mono text-[11px] font-semibold"><ArrowRight className="h-2.5 w-2.5 text-text-muted" />{episode.averageExitNative.toFixed(2)}</div></div>
          <div className="border-r border-hairline px-2.5 py-2"><div className="text-[8px] uppercase tracking-wider text-text-muted">Peak quantity</div><div className="mt-0.5 font-mono text-[11px] font-semibold">{fmtQty(episode.quantity)}</div></div>
          <div className="px-2.5 py-2"><div className="text-[8px] uppercase tracking-wider text-text-muted">Fees / currency</div><div className="mt-0.5 font-mono text-[11px] font-semibold">{fmtUSD(episode.feesUsd)} · {episode.currency}</div></div>
        </div>
        <div className={`mt-2.5 rounded-lg border px-2.5 py-2 text-[10px] leading-relaxed ${episode.thesis ? "border-blue-500/15 bg-blue-500/5 text-text-secondary" : "border-dashed border-hairline text-text-muted"}`}>
          <span className="mr-1 font-semibold text-text-primary">Thesis:</span>{episode.thesis || "No thesis recorded."}
          <span className="ml-2 text-text-muted">Planned risk: {episode.plannedRiskUsd == null ? "not recorded" : fmtUSD(episode.plannedRiskUsd)}</span>
        </div>
        <EpisodeActions episode={episode} />
      </div>
    </details>
  );
}

function FillRow({ trade, tradeNumber }: { trade: TradeDTO; tradeNumber: number }) {
  const executed = fillDate(trade.executedAt);
  const hasRealizedPnl = trade.realizedPnl !== 0;
  const isLong = trade.side === "buy";

  return (
    <tr className="h-11 transition-colors hover:bg-surface-2/55">
      <td className="px-3 font-mono text-[10px] text-text-muted sm:px-4">{tradeNumber}</td>
      <td className="px-3 sm:px-4">
        <div className="flex items-center gap-2">
          <SymbolLogo symbol={trade.symbol} size="xs" circular className="h-5 w-5 shrink-0" />
          <span className="font-mono text-[11px] font-bold text-text-primary">{trade.symbol}</span>
        </div>
      </td>
      <td className="px-3 text-[10px] text-text-muted sm:px-4">Entry</td>
      <td className={`px-3 text-[10px] font-bold uppercase tracking-[0.08em] sm:px-4 ${isLong ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}`}>
        {isLong ? "Long" : "Short"}
      </td>
      <td className="px-3 text-right text-[10px] text-text-muted sm:px-4">{executed}</td>
      <td className="px-3 text-right font-mono text-[10px] text-text-secondary sm:px-4">
        {trade.priceNative.toFixed(2)} <span className="text-[8px] text-text-muted">{trade.currency}</span>
      </td>
      <td className="px-3 text-right font-mono text-[10px] text-text-muted sm:px-4">{fmtQty(trade.quantity)}</td>
      <td className={`px-3 text-right font-mono text-[10px] font-semibold sm:px-4 ${hasRealizedPnl ? pnlColor(trade.realizedPnl) : "text-text-muted"}`}>
        {hasRealizedPnl ? `${trade.realizedPnl > 0 ? "+" : ""}${fmtUSD(trade.realizedPnl)}` : "—"}
      </td>
    </tr>
  );
}

function MobileFillRow({ trade, tradeNumber }: { trade: TradeDTO; tradeNumber: number }) {
  const hasRealizedPnl = trade.realizedPnl !== 0;
  const isLong = trade.side === "buy";

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b border-hairline px-3 py-2.5 last:border-b-0">
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="w-5 shrink-0 font-mono text-[9px] text-text-muted">{tradeNumber}</span>
        <SymbolLogo symbol={trade.symbol} size="xs" circular className="h-6 w-6 shrink-0" />
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="truncate font-mono text-[11px] font-bold text-text-primary">{trade.symbol}</span>
            <span className={`text-[8px] font-bold uppercase tracking-wider ${isLong ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}`}>{isLong ? "Long" : "Short"}</span>
          </div>
          <div className="mt-0.5 truncate text-[9px] text-text-muted">{fillDate(trade.executedAt)} · {fmtQty(trade.quantity)} @ {trade.priceNative.toFixed(2)} {trade.currency}</div>
        </div>
      </div>
      <div className={`font-mono text-[10px] font-semibold ${hasRealizedPnl ? pnlColor(trade.realizedPnl) : "text-text-muted"}`}>
        {hasRealizedPnl ? `${trade.realizedPnl > 0 ? "+" : ""}${fmtUSD(trade.realizedPnl)}` : "—"}
      </div>
    </div>
  );
}

export default function TradeHistoryTable({ trades: initialTrades }: { trades: TradeDTO[] }) {
  const [trades, setTrades] = useState(initialTrades);
  const [mode, setMode] = useState<"episodes" | "fills">("episodes");
  useEffect(() => {
    let active = true;
    void getTradeHistory().then(result => { if (active && result.success) setTrades(result.data); });
    return () => { active = false; };
  }, []);
  const episodes = useMemo(() => buildPositionEpisodes(trades), [trades]);

  const sortedTrades = [...trades].sort((a, b) => Date.parse(b.executedAt) - Date.parse(a.executedAt));

  return (
    <section className="overflow-hidden rounded-2xl sm:rounded-3xl border border-[var(--neu-rim)] bg-[var(--neu-surface)] shadow-sm neu-card">
      <header className="flex flex-col gap-3 border-b border-[var(--neu-rim-dark)] px-3 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl neu-inset-sm text-amber-500">
              <BookOpen className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-text-primary">Trade Journal & Ledger</h2>
              <p className="mt-0.5 text-xs text-text-muted">Review closed positions or inspect individual order fills.</p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 rounded-xl neu-inset-sm p-1 gap-1">
          <button
            type="button"
            aria-pressed={mode === "episodes"}
            onClick={() => setMode("episodes")}
            className={`flex h-8 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-all ${
              mode === "episodes" 
                ? "neu-convex text-text-primary shadow-xs font-bold" 
                : "text-text-muted hover:text-text-primary"
            }`}
          >
            <Share2 className="h-3.5 w-3.5" />Episodes
            <span className="rounded-md neu-inset-sm px-1.5 py-0.5 font-mono text-[9px]">{episodes.length}</span>
          </button>
          <button
            type="button"
            aria-pressed={mode === "fills"}
            onClick={() => setMode("fills")}
            className={`flex h-8 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-all ${
              mode === "fills" 
                ? "neu-convex text-text-primary shadow-xs font-bold" 
                : "text-text-muted hover:text-text-primary"
            }`}
          >
            <List className="h-3.5 w-3.5" />Fills
            <span className="rounded-md neu-inset-sm px-1.5 py-0.5 font-mono text-[9px]">{trades.length}</span>
          </button>
        </div>
      </header>

      <div className="custom-scrollbar max-h-[680px] overflow-auto">
        {mode === "episodes" ? (
          episodes.length === 0 ? (
            <div className="flex min-h-52 flex-col items-center justify-center px-6 py-12 text-center">
              <div className="flex h-11 w-11 items-center justify-center rounded-full border border-hairline bg-surface-2 text-text-muted">
                <BookOpen className="h-5 w-5" />
              </div>
              <div className="mt-3 text-xs font-semibold text-text-primary">No completed episodes yet</div>
              <p className="mt-1 max-w-xs text-[10px] leading-relaxed text-text-muted">An episode appears after a position is closed or reversed.</p>
            </div>
          ) : (
            <div>
              {episodes.map(episode => <EpisodeCard key={episode.id} episode={episode} />)}
            </div>
          )
        ) : (
          <>
          <div className="sm:hidden">
            {sortedTrades.map((trade, index) => <MobileFillRow key={trade.id} trade={trade} tradeNumber={trades.length - index} />)}
          </div>
          <table className="hidden w-full min-w-[780px] table-fixed whitespace-nowrap text-left sm:table">
            <colgroup>
              <col className="w-[4%]" />
              <col className="w-[15%]" />
              <col className="w-[8%]" />
              <col className="w-[10%]" />
              <col className="w-[20%]" />
              <col className="w-[14%]" />
              <col className="w-[14%]" />
              <col className="w-[15%]" />
            </colgroup>
            <thead className="sticky top-0 z-10 border-b border-hairline bg-surface-2/95 text-[9px] font-semibold uppercase tracking-[0.1em] text-text-muted backdrop-blur">
              <tr>
                <th className="px-3 py-2 sm:px-4">Trade #</th>
                <th className="px-3 py-2.5 sm:px-4">Symbol</th>
                <th className="px-3 py-2 sm:px-4">Type</th>
                <th className="px-3 py-2 sm:px-4">Signal</th>
                <th className="px-3 py-2 text-right sm:px-4">Date/Time</th>
                <th className="px-3 py-2 text-right sm:px-4">Price</th>
                <th className="px-3 py-2 text-right sm:px-4">Contracts</th>
                <th className="px-3 py-2 text-right sm:px-4">Profit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline">
              {sortedTrades.map((trade, index) => <FillRow key={trade.id} trade={trade} tradeNumber={trades.length - index} />)}
            </tbody>
          </table>
          </>
        )}
      </div>
    </section>
  );
}
