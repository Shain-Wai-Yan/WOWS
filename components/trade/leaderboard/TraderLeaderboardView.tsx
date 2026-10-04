"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import {
  Trophy,
  Crown,
  Search,
  Flame,
  ArrowUpRight,
  Zap,
  Activity,
  TrendingUp,
  TrendingDown,
  Shield,
  Globe,
  BarChart3,
  Star,
  Eye,
  ChevronRight,
  Lock,
} from "lucide-react";
import { AreaChart, Area, ResponsiveContainer } from "recharts";
import type { LeaderboardEntry } from "@/lib/paper-trading/types";
import { fmtUSD, fmtPct, pnlColor } from "@/components/trade/format";
import CopyTraderIdButton from "./CopyTraderIdButton";
import { TraderInsigniaIcon } from "@/components/customization/TraderInsignias";
import { telemetryAudio } from "./telemetryAudio";
import { Table, Td } from "@/components/trade/TableComponents";

// ─── Types ────────────────────────────────────────────────────────────────────
interface TraderLeaderboardViewProps {
  initialLeaderboard: LeaderboardEntry[];
  isAuthenticated?: boolean;
}
type FilterChip = "all" | "apex" | "streak" | "positive";

// ─── Equity Sparkline (Clean finance chart, no sunken trench) ──────────────────
function EquitySparkline({ returnPct, id }: { returnPct: number; id: string }) {
  const data = useMemo(() => {
    const pts = 16;
    const trend = returnPct / pts;
    const noise = (index: number) => {
      let seed = 2166136261;
      for (const char of `${id}:${index}`) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619);
      return ((seed >>> 0) / 4294967295) - 0.5;
    };
    return Array.from({ length: pts }, (_, i) => ({
      v: 100 + trend * i + noise(i) * Math.abs(returnPct || 1) * 0.25,
    }));
  }, [id, returnPct]);
  const isPositive = returnPct >= 0;
  const col = isPositive ? "#10b981" : "#f43f5e";
  const gradId = `spark-${id}`;
  return (
    <div className="w-full h-8 opacity-90">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 2, right: 0, left: 0, bottom: 2 }}>
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={col} stopOpacity={0.25} />
              <stop offset="100%" stopColor={col} stopOpacity={0.0} />
            </linearGradient>
          </defs>
          <Area
            type="monotone"
            dataKey="v"
            stroke={col}
            strokeWidth={1.5}
            fill={`url(#${gradId})`}
            dot={false}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

// ─── Rank Medal Icon ──────────────────────────────────────────────────────────
function RankIcon({ rank }: { rank: number }) {
  if (rank === 1) return <Crown className="h-4 w-4 text-amber-400 drop-shadow-[0_0_6px_rgba(251,191,36,0.6)]" />;
  if (rank === 2) return <Trophy className="h-4 w-4 text-sky-400" />;
  if (rank === 3) return <Trophy className="h-4 w-4 text-violet-400" />;
  return (
    <span className="font-mono text-xs text-text-muted tabular-nums font-semibold">
      #{rank < 10 ? `0${rank}` : rank}
    </span>
  );
}

// ─── Value Pitch Tiles ────────────────────────────────────────────────────────
const PITCH_TILES = [
  { icon: Shield, headline: "Real Markets", body: "Live market prices. Simulated capital. Real-time fill simulator." },
  { icon: Globe, headline: "Searchable TRD-ID", body: "Every trader is assigned a unique public desk identifier." },
  { icon: BarChart3, headline: "Audit-Grade Stats", body: "Win rate, drawdowns, and PnL curve recorded transparently." },
  { icon: Crown, headline: "Tiered Rankings", body: "Top traders earn Apex Grandmaster recognition." },
  { icon: Star, headline: "Milestone Badges", body: "Track win streaks and consistent execution history." },
  { icon: Zap, headline: "Fair Competition", body: "Equal start conditions, identical data feeds." },
] as const;

// ═════════════════════════════════════════════════════════════════════════════
// MAIN COMPONENT
// ═════════════════════════════════════════════════════════════════════════════
export default function TraderLeaderboardView({
  initialLeaderboard,
  isAuthenticated = false,
}: TraderLeaderboardViewProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState<FilterChip>("all");

  const totalTraders = initialLeaderboard.length;
  const totalVolume = initialLeaderboard.reduce((a, t) => a + t.equity, 0);
  const apexCount = initialLeaderboard.filter((t) => t.rank <= 5).length;
  const avgReturn =
    totalTraders > 0
      ? initialLeaderboard.reduce((a, t) => a + t.totalReturnPercent, 0) / totalTraders
      : 0;

  const podiumTraders = useMemo(
    () =>
      [1, 2, 3]
        .map((r) => initialLeaderboard.find((t) => t.rank === r))
        .filter(Boolean) as LeaderboardEntry[],
    [initialLeaderboard]
  );

  const exactIdMatch = useMemo(() => {
    const q = searchQuery.trim().toLowerCase().replace("_", "-");
    if (!q || q.length < 4) return null;
    return initialLeaderboard.find(
      (t) => (t.publicId || "").toLowerCase() === q.replace("-", "_")
    );
  }, [searchQuery, initialLeaderboard]);

  const filteredTraders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return initialLeaderboard.filter((t) => {
      if (
        q &&
        !t.name.toLowerCase().includes(q) &&
        !(t.publicId || "").toLowerCase().includes(q.replace("-", "_"))
      )
        return false;
      if (activeFilter === "apex" && t.rank > 5) return false;
      if (activeFilter === "streak" && (t.winStreak ?? 0) < 2) return false;
      if (activeFilter === "positive" && t.totalReturnPercent <= 0) return false;
      return true;
    });
  }, [initialLeaderboard, searchQuery, activeFilter]);

  const handleChipClick = (chip: FilterChip) => {
    setActiveFilter(chip);
    try {
      telemetryAudio.playTabSwitch();
    } catch {}
  };

  return (
    <div className="min-h-screen py-4 sm:py-6 space-y-5 sm:space-y-7">

      {/* ══════════════════════════════════════════════════════════════
          § 1  ENHANCED INSTITUTIONAL TOP HEADER
      ══════════════════════════════════════════════════════════════ */}
      <div className="neu-card rounded-2xl sm:rounded-3xl border border-[var(--neu-rim)] bg-[var(--neu-surface)] p-5 sm:p-7 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-5 sm:gap-6">
          {/* Left Title & Status */}
          <div className="space-y-2 max-w-2xl">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-amber-500/30 bg-amber-500/10 text-amber-500 text-[10px] font-mono font-bold uppercase tracking-wider">
                <Activity className="h-3 w-3" />
                WOWS Apex Arena
              </span>
              <span className="inline-flex items-center gap-1.5 text-[10px] font-mono text-text-muted uppercase tracking-wider">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                </span>
                Live Simulated Feeds
              </span>
            </div>

            <h1 className="text-2xl sm:text-4xl lg:text-5xl font-black tracking-tight text-text-primary uppercase leading-tight">
              Apex Trader <span className="text-amber-500">Leaderboard</span>
            </h1>

            <p className="text-xs sm:text-sm text-text-muted leading-relaxed">
              Audited simulated portfolio performance across the WOWS community. Verified PnL track records, zero-slippage execution benchmarks, and public trader dossiers.
            </p>
          </div>

          {/* Right Action CTA */}
          <div className="flex items-center gap-2.5 self-start md:self-center shrink-0">
            {!isAuthenticated ? (
              <>
                <Link
                  href="/sign-up"
                  className="h-9 sm:h-10 rounded-xl neu-btn bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-stone-950 font-bold px-4 text-xs shadow-md border border-amber-300/40 transition-all flex items-center gap-1.5 active:scale-[0.98]"
                >
                  Join Competition <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
                <Link
                  href="/sign-in"
                  className="h-9 sm:h-10 rounded-xl neu-btn border border-[var(--neu-rim)] px-3.5 text-xs font-semibold text-text-secondary hover:text-text-primary transition-all flex items-center gap-1"
                >
                  <Lock className="h-3 w-3" /> Sign In
                </Link>
              </>
            ) : (
              <Link
                href="/trade"
                className="h-9 sm:h-10 rounded-xl neu-btn bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-stone-950 font-bold px-4 text-xs shadow-md border border-amber-300/40 transition-all flex items-center gap-1.5 active:scale-[0.98]"
              >
                Open Trading Desk <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>
        </div>

        {/* ── METRIC TELEMETRY RIBBON ── */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mt-6 pt-6 border-t border-[var(--neu-rim-dark)]/25">
          <div className="p-3 sm:p-3.5 rounded-xl border border-[var(--neu-rim)] bg-[var(--neu-surface-raised)]/40 flex flex-col justify-between">
            <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-text-muted mb-1 flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-text-muted/60" />
              Active Desks
            </div>
            <div className="font-mono text-base sm:text-xl font-bold tracking-tight text-text-primary">
              {totalTraders} <span className="text-[11px] font-normal text-text-muted">registered</span>
            </div>
          </div>

          <div className="p-3 sm:p-3.5 rounded-xl border border-[var(--neu-rim)] bg-[var(--neu-surface-raised)]/40 flex flex-col justify-between">
            <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-text-muted mb-1 flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
              Apex Tier
            </div>
            <div className="font-mono text-base sm:text-xl font-bold tracking-tight text-amber-500">
              {apexCount} <span className="text-[11px] font-normal text-text-muted">Grandmasters</span>
            </div>
          </div>

          <div className="p-3 sm:p-3.5 rounded-xl border border-[var(--neu-rim)] bg-[var(--neu-surface-raised)]/40 flex flex-col justify-between">
            <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-text-muted mb-1 flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-sky-500" />
              Capital Tracked
            </div>
            <div className="font-mono text-base sm:text-xl font-bold tracking-tight text-text-primary">
              ${Math.round(totalVolume / 1000).toLocaleString()}K{" "}
              <span className="text-[11px] font-normal text-text-muted">simulated USD</span>
            </div>
          </div>

          <div className="p-3 sm:p-3.5 rounded-xl border border-[var(--neu-rim)] bg-[var(--neu-surface-raised)]/40 flex flex-col justify-between">
            <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-text-muted mb-1 flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Desk Avg Return
            </div>
            <div className={`font-mono text-base sm:text-xl font-bold tracking-tight ${pnlColor(avgReturn)}`}>
              {avgReturn >= 0 ? "+" : ""}
              {avgReturn.toFixed(2)}%
            </div>
          </div>
        </div>
      </div>

      {/* ══════════════════════════════════════════════════════════════
          § 2  APEX GRANDMASTERS (TOP 3 PODIUM)
      ══════════════════════════════════════════════════════════════ */}
      {podiumTraders.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-2">
              <Trophy className="h-4 w-4 text-amber-500" />
              <h2 className="text-sm font-bold text-text-primary uppercase tracking-wider">
                Apex Grandmasters Top 3
              </h2>
            </div>
            <span className="text-[11px] font-mono text-text-muted hidden sm:inline">
              Updated live against market fills
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {podiumTraders.map((trader) => {
              const rank = trader.rank;
              const isGold = rank === 1;
              const isSilver = rank === 2;
              const publicId = trader.publicId;
              const profileLink = publicId ? `/trader/${publicId}` : "/trade/leaderboard";
              const returnTone = pnlColor(trader.totalReturnPercent);

              const accentBorder = isGold
                ? "border-amber-500/50 shadow-[0_0_24px_rgba(245,158,11,0.08)]"
                : isSilver
                ? "border-sky-500/35"
                : "border-purple-500/35";

              const badgeColor = isGold
                ? "text-amber-500 border-amber-500/40 bg-amber-500/10"
                : isSilver
                ? "text-sky-500 border-sky-500/40 bg-sky-500/10"
                : "text-purple-500 border-purple-500/40 bg-purple-500/10";

              return (
                <div
                  key={rank}
                  className={`neu-card rounded-2xl border ${accentBorder} bg-[var(--neu-surface)] p-4 sm:p-5 shadow-sm transition-all hover:translate-y-[-2px] flex flex-col justify-between`}
                >
                  <div>
                    {/* Top Row: Badge & Copy ID */}
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg border text-[10px] font-mono font-bold uppercase tracking-wider ${badgeColor}`}
                      >
                        <RankIcon rank={rank} />
                        {isGold ? "Rank #1 Crown" : isSilver ? "Rank #2 Master" : "Rank #3 Master"}
                      </span>
                      {publicId && (
                        <CopyTraderIdButton
                          traderId={publicId}
                          variant="minimal"
                          className="text-[11px] font-mono text-text-muted hover:text-amber-500 py-0.5 px-1.5 rounded transition-colors"
                        />
                      )}
                    </div>

                    {/* Trader Info */}
                    <div className="flex items-center gap-3 mb-3">
                      <div className="h-10 w-10 rounded-xl border border-[var(--neu-rim)] bg-[var(--neu-surface-raised)] flex items-center justify-center shrink-0">
                        <TraderInsigniaIcon
                          id={
                            trader.customInsignia ||
                            (isGold ? "golden-crown" : isSilver ? "cyber-bull" : "shadow-falcon")
                          }
                          size={22}
                          aura={trader.customThemeColor}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <Link
                            href={profileLink}
                            className="font-bold text-sm text-text-primary hover:text-amber-500 transition-colors truncate"
                          >
                            {trader.name}
                          </Link>
                          {trader.isCurrentUser && (
                            <span className="rounded px-1.5 py-0.5 text-[8px] font-black bg-amber-500 text-stone-950 shrink-0">
                              YOU
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] font-mono text-text-muted truncate mt-0.5">
                          {trader.customBio || "Simulated trading desk"}
                        </div>
                      </div>
                    </div>

                    {/* Equity & Return Banner */}
                    <div className="flex items-baseline justify-between border-t border-b border-[var(--neu-rim-dark)]/25 py-2.5 my-2.5">
                      <div>
                        <div className="text-[9px] uppercase tracking-wider text-text-muted font-mono font-semibold">
                          Account Equity
                        </div>
                        <div className="text-base font-bold font-mono text-text-primary mt-0.5">
                          {fmtUSD(trader.equity)}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-[9px] uppercase tracking-wider text-text-muted font-mono font-semibold">
                          Total Return
                        </div>
                        <div className={`text-base font-bold font-mono mt-0.5 ${returnTone}`}>
                          {fmtPct(trader.totalReturnPercent)}
                        </div>
                      </div>
                    </div>

                    {/* Mini Sparkline */}
                    <div className="py-1">
                      <EquitySparkline returnPct={trader.totalReturnPercent} id={`podium-${rank}`} />
                    </div>
                  </div>

                  {/* Card Footer */}
                  <div className="mt-3 pt-2.5 border-t border-[var(--neu-rim-dark)]/25 flex items-center justify-between">
                    <span className="text-[11px] font-mono text-text-muted">
                      IDX_{1500 + Math.round(trader.totalReturnPercent * 10)}
                      {(trader.winStreak ?? 0) >= 2 && (
                        <span className="text-amber-500 ml-2 font-bold inline-flex items-center gap-0.5">
                          <Flame className="h-3 w-3" />
                          {trader.winStreak} streak
                        </span>
                      )}
                    </span>
                    <Link
                      href={profileLink}
                      onClick={() => {
                        try {
                          telemetryAudio.playBlip(1200);
                        } catch {}
                      }}
                      className="inline-flex items-center gap-1 text-xs font-mono font-semibold text-text-secondary hover:text-amber-500 transition-colors"
                    >
                      <Eye className="h-3 w-3" />
                      <span>Inspect Dossier</span>
                      <ArrowUpRight className="h-3 w-3" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════
          § 3  FULL COMMUNITY RANKINGS (Main Terminal Table)
      ══════════════════════════════════════════════════════════════ */}
      <div className="neu-card rounded-2xl sm:rounded-3xl border border-[var(--neu-rim)] bg-[var(--neu-surface)] p-4 sm:p-6 shadow-sm overflow-hidden">
        <div className="space-y-4">

          {/* Header & Filter Controls */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-[var(--neu-rim-dark)]/25 pb-3">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-amber-500" />
              <h3 className="text-sm font-bold text-text-primary uppercase tracking-wider">
                Rankings Matrix
              </h3>
              <span className="text-xs font-mono text-text-muted">
                ({filteredTraders.length} of {totalTraders} desks)
              </span>
            </div>

            {/* Filter Pills */}
            <div className="flex items-center rounded-xl border border-[var(--neu-rim)]/50 bg-[var(--neu-surface-raised)]/70 p-1 gap-1 overflow-x-auto no-scrollbar">
              {(["all", "apex", "streak", "positive"] as FilterChip[]).map((chip) => {
                const labels: Record<FilterChip, string> = {
                  all: "All Desks",
                  apex: "Apex Top 5",
                  streak: "Win Streaks",
                  positive: "+ Positive PnL",
                };
                const active = activeFilter === chip;
                return (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => handleChipClick(chip)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                      active
                        ? "bg-[var(--neu-surface)] text-amber-500 font-bold shadow-xs"
                        : "text-text-muted hover:text-text-primary hover:bg-[var(--neu-surface)]/40"
                    }`}
                  >
                    {labels[chip]}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Search Bar */}
          <div className="relative">
            <div className="flex items-center rounded-xl border border-[var(--neu-rim)] bg-[var(--neu-surface-raised)]/40 px-3.5 py-2 text-sm focus-within:border-amber-500/50 transition-colors">
              <Search className="h-4 w-4 text-text-muted mr-2.5 shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search trader name or TRD-ID (e.g. TRD-4F9A)..."
                className="w-full bg-transparent text-text-primary placeholder:text-text-muted text-xs sm:text-sm font-mono focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="text-text-muted hover:text-text-primary text-xs px-1.5 py-0.5 rounded ml-1 cursor-pointer"
                >
                  ✕
                </button>
              )}
            </div>
          </div>

          {/* Exact Match Alert */}
          {exactIdMatch && (
            <div className="p-3 rounded-xl border border-amber-500/30 bg-amber-500/8 flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2">
                <Zap className="h-4 w-4 text-amber-500 shrink-0" />
                <span className="font-mono">
                  <strong className="text-amber-500">Found:</strong> {exactIdMatch.name} [{exactIdMatch.publicId}]
                </span>
              </div>
              <Link
                href={`/trader/${exactIdMatch.publicId}`}
                className="neu-btn px-2.5 py-1 rounded-lg text-xs font-mono font-bold text-text-primary hover:text-amber-500 border border-[var(--neu-rim)]"
              >
                Inspect Desk ↗
              </Link>
            </div>
          )}

          {/* Empty State */}
          {filteredTraders.length === 0 ? (
            <div className="py-12 text-center text-text-muted text-xs font-mono">
              No traders found matching your criteria.
            </div>
          ) : (
            <>
              {/* ── MOBILE-FRIENDLY VIEW (< sm) ── */}
              <div className="block sm:hidden divide-y divide-[var(--neu-rim-dark)]/25">
                {filteredTraders.map((t) => {
                  const publicId = t.publicId;
                  const profileLink = publicId ? `/trader/${publicId}` : "/trade/leaderboard";
                  const returnTone = pnlColor(t.totalReturnPercent);

                  return (
                    <Link
                      key={t.rank}
                      href={profileLink}
                      className={`flex items-center justify-between py-3 px-2 rounded-xl transition-all active:scale-[0.99] ${
                        t.isCurrentUser
                          ? "bg-amber-500/10 border border-amber-500/25 my-1"
                          : "hover:bg-[var(--neu-surface-raised)]"
                      }`}
                    >
                      {/* Left: Rank & Trader Info */}
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-6 flex justify-center shrink-0">
                          <RankIcon rank={t.rank} />
                        </div>

                        <div className="h-8.5 w-8.5 rounded-xl border border-[var(--neu-rim)] bg-[var(--neu-surface-raised)] flex items-center justify-center shrink-0">
                          <TraderInsigniaIcon
                            id={
                              t.customInsignia ||
                              (t.rank === 1 ? "golden-crown" : t.rank === 2 ? "cyber-bull" : "shadow-falcon")
                            }
                            size={18}
                            aura={t.customThemeColor}
                          />
                        </div>

                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-xs text-text-primary truncate max-w-[120px]">
                              {t.name}
                            </span>
                            {t.isCurrentUser && (
                              <span className="rounded px-1.5 py-0.2 text-[8px] font-black bg-amber-500 text-stone-950 shrink-0">
                                YOU
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-mono text-text-muted mt-0.5">
                            {fmtUSD(t.equity)}
                          </div>
                        </div>
                      </div>

                      {/* Right: Return & Action */}
                      <div className="flex items-center gap-2 shrink-0 text-right">
                        <div>
                          <div className={`font-mono text-xs font-bold ${returnTone}`}>
                            {fmtPct(t.totalReturnPercent)}
                          </div>
                          <div className="text-[9px] uppercase tracking-wider text-text-muted font-medium">
                            Return
                          </div>
                        </div>
                        <span className="inline-flex items-center justify-center h-7 w-7 rounded-lg text-text-secondary">
                          <ChevronRight className="h-3.5 w-3.5" />
                        </span>
                      </div>
                    </Link>
                  );
                })}
              </div>

              {/* ── DESKTOP TABLE VIEW (>= sm) ── */}
              <div className="hidden sm:block">
                <Table
                  headers={[
                    "Rank",
                    "Trader",
                    "Trader ID",
                    "Account Equity",
                    "Total Return",
                    "Perf. Index",
                    "Action",
                  ]}
                  className="text-xs sm:text-sm"
                  containerClassName="-mx-1 sm:mx-0"
                >
                  {filteredTraders.map((t) => {
                    const publicId = t.publicId;
                    const profileLink = publicId ? `/trader/${publicId}` : "/trade/leaderboard";
                    const returnTone = pnlColor(t.totalReturnPercent);

                    return (
                      <tr
                        key={t.rank}
                        className={`group transition-colors ${
                          t.isCurrentUser
                            ? "bg-amber-500/[0.06] hover:bg-amber-500/[0.10] border-l-2 border-l-amber-500"
                            : "hover:bg-[var(--neu-surface-raised)] border-l-2 border-l-transparent"
                        }`}
                      >
                        {/* Rank */}
                        <Td className="w-14 text-left">
                          <RankIcon rank={t.rank} />
                        </Td>

                        {/* Trader Profile */}
                        <Td className="text-left font-medium">
                          <div className="flex items-center gap-3">
                            <div className="h-9 w-9 rounded-xl border border-[var(--neu-rim)] bg-[var(--neu-surface-raised)] flex items-center justify-center shrink-0">
                              <TraderInsigniaIcon
                                id={
                                  t.customInsignia ||
                                  (t.rank === 1 ? "golden-crown" : t.rank === 2 ? "cyber-bull" : "shadow-falcon")
                                }
                                size={20}
                                aura={t.customThemeColor}
                              />
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <Link
                                  href={profileLink}
                                  className="font-bold text-sm text-text-primary group-hover:text-amber-500 transition-colors"
                                >
                                  {t.name}
                                </Link>
                                {t.isCurrentUser && (
                                  <span className="rounded px-1.5 py-0.5 text-[9px] font-black bg-amber-500 text-stone-950 shrink-0">
                                    YOU
                                  </span>
                                )}
                              </div>
                              {t.customBio && (
                                <div className="text-[11px] text-text-muted truncate max-w-[200px] mt-0.5 font-normal">
                                  {t.customBio}
                                </div>
                              )}
                            </div>
                          </div>
                        </Td>

                        {/* Public TRD-ID (Minimal sleek copy button, no bloated pill) */}
                        <Td className="text-left">
                          {publicId ? (
                            <CopyTraderIdButton
                              traderId={publicId}
                              variant="minimal"
                              className="text-xs font-mono text-text-muted hover:text-amber-500 py-1 px-1.5 rounded transition-colors"
                            />
                          ) : (
                            <span className="text-xs font-mono text-text-muted/50">—</span>
                          )}
                        </Td>

                        {/* Equity */}
                        <Td mono className="font-bold text-text-primary text-right">
                          <Link href={profileLink} className="hover:text-amber-500 transition-colors">
                            {fmtUSD(t.equity)}
                          </Link>
                        </Td>

                        {/* Return */}
                        <Td mono className={`font-bold text-right ${returnTone}`}>
                          <Link href={profileLink} className="inline-flex items-center gap-1 justify-end">
                            {t.totalReturnPercent >= 0 ? (
                              <TrendingUp className="h-3.5 w-3.5 shrink-0" />
                            ) : (
                              <TrendingDown className="h-3.5 w-3.5 shrink-0" />
                            )}
                            {fmtPct(t.totalReturnPercent)}
                          </Link>
                        </Td>

                        {/* Performance Index */}
                        <Td mono className="text-right">
                          <div className="inline-flex items-center gap-1.5 justify-end">
                            <span className="font-mono text-xs text-text-secondary">
                              IDX {1500 + Math.round(t.totalReturnPercent * 10)}
                            </span>
                            {(t.winStreak ?? 0) >= 2 && (
                              <span className="text-amber-500 text-xs font-mono font-bold inline-flex items-center gap-0.5 ml-1">
                                <Flame className="h-3 w-3" />
                                {t.winStreak}
                              </span>
                            )}
                          </div>
                        </Td>

                        {/* Action */}
                        <Td className="text-right">
                          <Link
                            href={profileLink}
                            onClick={() => {
                              try {
                                telemetryAudio.playBlip(1200);
                              } catch {}
                            }}
                            className="inline-flex items-center gap-1 text-xs font-mono font-semibold text-text-muted group-hover:text-amber-500 transition-colors"
                          >
                            <span>Inspect</span>
                            <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                          </Link>
                        </Td>
                      </tr>
                    );
                  })}
                </Table>
              </div>
            </>
          )}
        </div>
      </div>

      {/* ══════════════════════════════════════════════════════════════
          § 4  PLATFORM VALUE STRIP (For Unauthenticated Users)
      ══════════════════════════════════════════════════════════════ */}
      {!isAuthenticated && (
        <div className="neu-card rounded-2xl sm:rounded-3xl border border-[var(--neu-rim)] bg-[var(--neu-surface)] p-5 sm:p-7 shadow-sm space-y-5">
          <div className="text-center sm:text-left">
            <h3 className="text-base sm:text-lg font-bold text-text-primary uppercase tracking-wider">
              Compete on the WOWS Simulated Trading Desk
            </h3>
            <p className="text-xs sm:text-sm text-text-muted mt-0.5">
              Practice trading with real-time equity & crypto data feeds. Zero capital at risk, permanent public track records.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {PITCH_TILES.map((t) => (
              <div
                key={t.headline}
                className="rounded-xl border border-[var(--neu-rim)] bg-[var(--neu-surface-raised)]/40 p-3.5 flex items-start gap-3"
              >
                <t.icon className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
                <div>
                  <div className="text-xs font-bold text-text-primary">{t.headline}</div>
                  <div className="text-[11px] text-text-muted mt-0.5">{t.body}</div>
                </div>
              </div>
            ))}
          </div>

          <div className="pt-3 flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-[var(--neu-rim-dark)]/25">
            <span className="text-xs text-text-muted font-mono">
              Ready to record your edge on the permanent ledger?
            </span>
            <div className="flex items-center gap-2">
              <Link
                href="/sign-up"
                className="h-8.5 rounded-xl neu-btn bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-stone-950 font-bold px-4 text-xs shadow-md border border-amber-300/40 transition-all flex items-center gap-1 active:scale-[0.98]"
              >
                Create Account <ArrowUpRight className="h-3 w-3" />
              </Link>
              <Link
                href="/sign-in"
                className="h-8.5 rounded-xl neu-btn border border-[var(--neu-rim)] px-3.5 text-xs font-semibold text-text-secondary hover:text-text-primary transition-all flex items-center gap-1"
              >
                <Lock className="h-3 w-3" /> Sign In
              </Link>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
