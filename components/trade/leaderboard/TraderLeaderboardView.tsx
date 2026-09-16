"use client";

import React, { useState, useMemo, useRef } from "react";
import Link from "next/link";
import {
  Trophy,
  Crown,
  Search,
  Flame,
  ArrowUpRight,
  Zap,
  Users,
  Coins,
  Sparkles,
  Activity,
  TrendingUp,
  Shield,
  Globe,
  BarChart3,
  Star,
  Eye,
  ChevronRight,
  Lock,
} from "lucide-react";
import {
  motion,
  AnimatePresence,
  useInView,
  useMotionValue,
  useSpring,
  useTransform,
  useScroll,
} from "framer-motion";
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

// ─── Animated Spring Counter ─────────────────────────────────────────────────
function AnimatedCounter({ value, prefix = "", suffix = "", className = "" }: {
  value: number; prefix?: string; suffix?: string; className?: string;
}) {
  const motionVal = useMotionValue(0);
  const spring = useSpring(motionVal, { stiffness: 50, damping: 18 });
  const [display, setDisplay] = useState(0);
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  React.useEffect(() => { if (inView) motionVal.set(value); }, [inView, value, motionVal]);
  React.useEffect(() => spring.on("change", (v) => setDisplay(Math.round(v))), [spring]);
  return <span ref={ref} className={className}>{prefix}{display.toLocaleString()}{suffix}</span>;
}

// ─── Equity Sparkline ─────────────────────────────────────────────────────────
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
      v: 100 + trend * i + noise(i) * Math.abs(returnPct) * 0.2,
    }));
  }, [id, returnPct]);
  const col = returnPct >= 0 ? "#22c55e" : "#ef4444";
  const gradId = `spark-${id}`;
  return (
    <ResponsiveContainer width="100%" height={40}>
      <AreaChart data={data} margin={{ top: 3, right: 0, left: 0, bottom: 3 }}>
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={col} stopOpacity={0.25} />
            <stop offset="100%" stopColor={col} stopOpacity={0} />
          </linearGradient>
        </defs>
        <Area type="monotone" dataKey="v" stroke={col} strokeWidth={2}
          fill={`url(#${gradId})`} dot={false} isAnimationActive animationDuration={1200} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

// ─── Rank Icon ────────────────────────────────────────────────────────────────
function RankIcon({ rank }: { rank: number }) {
  if (rank === 1) return <Crown className="h-4 w-4 text-amber-500 drop-shadow-[0_0_6px_rgba(245,158,11,0.7)]" />;
  if (rank === 2) return <Trophy className="h-4 w-4 text-sky-500" />;
  if (rank === 3) return <Trophy className="h-4 w-4 text-violet-500" />;
  return <span className="font-mono text-[11px] text-muted-foreground tabular-nums">#{rank < 10 ? `0${rank}` : rank}</span>;
}

// ─── Stat Orb — for CTA section ───────────────────────────────────────────────
function StatOrb({ label, value, sub, color }: {
  label: string; value: string; sub: string; color: "amber" | "emerald" | "sky";
}) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true });
  const txt = color === "amber" ? "text-amber-500" : color === "emerald" ? "text-emerald-500" : "text-sky-500";
  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, y: 15 }}
      animate={inView ? { opacity: 1, y: 0 } : {}}
      transition={{ duration: 0.5, type: "spring", stiffness: 80 }}
      className="flex flex-col items-center text-center px-4 py-2"
    >
      <div className={`text-4xl sm:text-5xl font-black font-mono ${txt} leading-none mb-3 drop-shadow-sm`}>{value}</div>
      <div className="text-xs sm:text-sm font-bold text-foreground uppercase tracking-widest">{label}</div>
      <div className="text-[10px] font-mono text-muted-foreground mt-2">{sub}</div>
    </motion.div>
  );
}

// ─── Scroll-parallax hero accent ──────────────────────────────────────────────
function HeroGlow() {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], [0, -60]);
  return (
    <div ref={ref} className="pointer-events-none absolute inset-0 overflow-hidden">
      <motion.div style={{ y }} className="absolute -top-32 -right-32 h-[500px] w-[500px] rounded-full bg-amber-500/8 dark:bg-amber-500/12 blur-[100px]" />
      <motion.div style={{ y: useTransform(scrollYProgress, [0, 1], [0, 40]) }} className="absolute top-1/2 -left-40 h-[400px] w-[400px] rounded-full bg-sky-500/6 dark:bg-sky-500/10 blur-[90px]" />
    </div>
  );
}

// ─── Feature tiles for CTA pitch ─────────────────────────────────────────────
const PITCH_TILES = [
  { icon: Shield, headline: "Real markets.", body: "Live prices. Simulated capital. Zero risk.", color: "amber" },
  { icon: Globe, headline: "Searchable ID.", body: "Your TRD-ID is public. Your returns, too.", color: "sky" },
  { icon: BarChart3, headline: "Raw analytics.", body: "Win rate. Max drawdown. PnL curve. All public.", color: "emerald" },
  { icon: Crown, headline: "Tiered ranking.", body: "Bronze to Apex Grandmaster. Earned, not given.", color: "amber" },
  { icon: Star, headline: "Milestone badges.", body: "Achievements that prove consistency over time.", color: "sky" },
  { icon: Zap, headline: "No excuses.", body: "Same data. Same prices. Different results.", color: "emerald" },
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
  const avgReturn = totalTraders > 0
    ? initialLeaderboard.reduce((a, t) => a + t.totalReturnPercent, 0) / totalTraders : 0;

  const podiumTraders = useMemo(
    () => [1, 2, 3].map((r) => initialLeaderboard.find((t) => t.rank === r)).filter(Boolean) as LeaderboardEntry[],
    [initialLeaderboard]
  );

  const exactIdMatch = useMemo(() => {
    const q = searchQuery.trim().toLowerCase().replace("_", "-");
    if (!q || q.length < 5) return null;
    return initialLeaderboard.find((t) => (t.publicId || "").toLowerCase() === q.replace("-", "_"));
  }, [searchQuery, initialLeaderboard]);

  const filteredTraders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return initialLeaderboard.filter((t) => {
      if (q && !t.name.toLowerCase().includes(q) && !(t.publicId || "").toLowerCase().includes(q.replace("-", "_"))) return false;
      if (activeFilter === "apex" && t.rank > 5) return false;
      if (activeFilter === "streak" && (t.winStreak ?? 0) < 2) return false;
      if (activeFilter === "positive" && t.totalReturnPercent <= 0) return false;
      return true;
    });
  }, [initialLeaderboard, searchQuery, activeFilter]);

  const handleChipClick = (chip: FilterChip) => {
    setActiveFilter(chip);
    try { telemetryAudio.playTabSwitch(); } catch {}
  };

  // Desktop podium: silver | gold | bronze (visual height drama)
  // Mobile podium: gold | silver | bronze (rank order, most important first)
  const desktopPodiumOrder = useMemo(() => {
    const t1 = podiumTraders.find((t) => t.rank === 1);
    const t2 = podiumTraders.find((t) => t.rank === 2);
    const t3 = podiumTraders.find((t) => t.rank === 3);
    return [t2, t1, t3].filter(Boolean) as LeaderboardEntry[];
  }, [podiumTraders]);

  const heroRef = useRef<HTMLDivElement>(null);
  const heroInView = useInView(heroRef, { once: true, margin: "-50px" });
  const ctaRef = useRef<HTMLDivElement>(null);
  const ctaInView = useInView(ctaRef, { once: true, margin: "-80px" });

  return (
    <div className="min-h-screen">

      {/* ══════════════════════════════════════════════════════════════
          § 1  HERO
      ══════════════════════════════════════════════════════════════ */}
      <section ref={heroRef} className="relative pt-10 pb-12 border-b border-border overflow-hidden">
        <HeroGlow />

        <div className="relative z-10">
          {/* Eyebrow */}
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={heroInView ? { opacity: 1, y: 0 } : {}}
            transition={{ duration: 0.4 }}
            className="flex items-center gap-3 mb-5"
          >
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 border border-amber-500/35 bg-amber-500/8 text-amber-600 dark:text-amber-400 text-[10px] font-mono font-bold uppercase tracking-widest">
              <Activity className="h-3 w-3" />
              WOWS Trader Arena
            </span>
            <span className="flex items-center gap-1.5 text-[10px] font-mono text-muted-foreground uppercase tracking-widest">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
              Live
            </span>
          </motion.div>

          {/* Headline — dynamic by auth state */}
          <div className="overflow-hidden mb-3">
            {(isAuthenticated ? ["Apex", "Leaderboard"] : ["Prove it", "here first."]).map((word, i) => (
              <motion.div
                key={word}
                initial={{ y: "100%", opacity: 0 }}
                animate={heroInView ? { y: 0, opacity: 1 } : {}}
                transition={{ duration: 0.5, delay: 0.08 + i * 0.1, ease: [0.22, 1, 0.36, 1] }}
              >
                <span className={`block text-4xl sm:text-5xl lg:text-6xl font-black tracking-tight uppercase leading-[1.05] ${
                  i === 1 ? "text-amber-500"
                  : "text-foreground"
                }`}>
                  {word}
                </span>
              </motion.div>
            ))}
          </div>

          <motion.p
            initial={{ opacity: 0, y: 8 }}
            animate={heroInView ? { opacity: 1, y: 0 } : {}}
            transition={{ duration: 0.4, delay: 0.36 }}
            className="text-sm text-muted-foreground max-w-md leading-relaxed mb-7"
          >
            {isAuthenticated
              ? "Live simulated rankings. Public trader dossiers. Real prices, zero risk."
              : "A paper-trading arena where returns are public, verified, and permanent. Your performance, on record."}
          </motion.p>

          {/* Hero CTA — unauthenticated only */}
          {!isAuthenticated && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={heroInView ? { opacity: 1, y: 0 } : {}}
              transition={{ duration: 0.4, delay: 0.44 }}
              className="flex flex-col sm:flex-row items-start sm:items-center gap-3 mb-10"
            >
              <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
                <Link
                  href="/sign-up"
                  className="inline-flex items-center gap-2.5 px-6 py-3 bg-amber-500 hover:bg-amber-400 text-black font-black text-sm uppercase tracking-widest transition-colors shadow-[0_4px_32px_rgba(245,158,11,0.3)] hover:shadow-[0_4px_48px_rgba(245,158,11,0.45)]"
                >
                  Start for free
                  <ArrowUpRight className="h-4 w-4" />
                </Link>
              </motion.div>
              <Link
                href="/sign-in"
                className="text-sm font-mono text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1.5"
              >
                <Lock className="h-3 w-3" />
                Already competing?
              </Link>
            </motion.div>
          )}

          {/* Live stat grid */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={heroInView ? { opacity: 1, y: 0 } : {}}
            transition={{ duration: 0.5, delay: 0.28 }}
            className="grid grid-cols-2 sm:grid-cols-4 gap-3"
          >
            {[
              { icon: Users, label: "Active Desks", value: totalTraders, prefix: "", suffix: "", c: "amber" },
              { icon: Crown, label: "Apex Tier", value: apexCount, prefix: "", suffix: "", c: "sky" },
              { icon: Coins, label: "Sim Capital", value: Math.round(totalVolume / 1000), prefix: "$", suffix: "K", c: "emerald" },
              { icon: TrendingUp, label: "Avg. Return", value: Math.round(Math.abs(avgReturn) * 10) / 10, prefix: avgReturn >= 0 ? "+" : "−", suffix: "%", c: avgReturn >= 0 ? "emerald" : "rose" },
            ].map((s, i) => (
              <motion.div
                key={s.label}
                initial={{ opacity: 0, y: 10 }}
                animate={heroInView ? { opacity: 1, y: 0 } : {}}
                transition={{ duration: 0.35, delay: 0.35 + i * 0.07 }}
                className="border border-border bg-card/70 px-4 py-3.5 flex flex-col gap-1.5 hover:border-border/70 hover:bg-card transition-all"
              >
                <s.icon className={`h-3.5 w-3.5 ${s.c === "amber" ? "text-amber-500" : s.c === "sky" ? "text-sky-500" : s.c === "emerald" ? "text-emerald-500" : "text-rose-500"}`} />
                <div className="text-2xl font-black font-mono text-foreground leading-none">
                  <AnimatedCounter value={s.value} prefix={s.prefix} suffix={s.suffix} />
                </div>
                <div className="text-[10px] font-mono text-muted-foreground uppercase tracking-widest">{s.label}</div>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════════════
          § 2  APEX GRANDMASTERS PODIUM
      ══════════════════════════════════════════════════════════════ */}
      {podiumTraders.length > 0 && (
        <section className="py-10 border-b border-border">
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.35 }}
            className="flex items-center justify-between mb-7"
          >
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-amber-500" />
              <h2 className="text-[11px] font-mono font-bold uppercase tracking-widest text-muted-foreground">
                Apex Grandmasters // Top 3
              </h2>
            </div>
            <span className="hidden sm:block text-[10px] font-mono text-muted-foreground/50 uppercase tracking-widest">
              Select trader for full dossier
            </span>
          </motion.div>

          {/* ── MOBILE: rank order 1→2→3 ── */}
          <div className="flex flex-col gap-4 md:hidden">
            {podiumTraders.map((trader, i) => {
              const rank = trader.rank;
              const cfg = rank === 1
                ? { badgeCls: "bg-amber-500 text-black", borderCls: "border-amber-500/50", accentCls: "text-amber-500", lineCls: "from-amber-500/60 via-amber-400 to-amber-500/60", glowCls: "shadow-[0_0_24px_rgba(245,158,11,0.14)]" }
                : rank === 2
                ? { badgeCls: "bg-sky-500 text-black", borderCls: "border-sky-500/40", accentCls: "text-sky-500", lineCls: "from-sky-500/50 via-sky-400 to-sky-500/50", glowCls: "" }
                : { badgeCls: "bg-violet-500 text-white", borderCls: "border-violet-500/40", accentCls: "text-violet-500", lineCls: "from-violet-500/50 via-violet-400 to-violet-500/50", glowCls: "" };

              const publicId = trader.publicId;
              const profileLink = publicId ? `/trader/${publicId}` : "/trade/leaderboard";
              const returnTone = pnlColor(trader.totalReturnPercent);

              return (
                <motion.div
                  key={rank}
                  initial={{ opacity: 0, x: -20 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.4, delay: i * 0.09 }}
                  className={`relative border bg-card ${cfg.borderCls} ${cfg.glowCls}`}
                >
                  <div className={`h-0.5 w-full bg-gradient-to-r ${cfg.lineCls}`} />
                  <div className="p-4">
                    <div className="flex items-center justify-between mb-4">
                      <span className={`px-2.5 py-0.5 text-[10px] font-mono font-black uppercase tracking-widest ${cfg.badgeCls}`}>
                        #{rank} {rank === 1 ? "CROWN_APEX" : rank === 2 ? "SILVER_MASTER" : "BRONZE_MASTER"}
                      </span>
                      {publicId && <CopyTraderIdButton traderId={publicId} />}
                    </div>

                    <div className="flex items-center gap-3 mb-4">
                      <div className={`relative h-12 w-12 border-2 bg-background flex items-center justify-center shrink-0 ${cfg.borderCls}`}>
                        <TraderInsigniaIcon
                          id={trader.customInsignia || (rank === 1 ? "golden-crown" : rank === 2 ? "cyber-bull" : "shadow-falcon")}
                          size={28}
                          aura={trader.customThemeColor || (rank === 1 ? "amber" : rank === 2 ? "cyan" : "purple")}
                        />
                        <span className={`absolute -bottom-1.5 -right-1.5 h-4 w-4 text-[8px] font-black flex items-center justify-center ${cfg.badgeCls}`}>{rank}</span>
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <Link href={profileLink} className={`font-black text-base uppercase tracking-tight ${cfg.accentCls}`}>{trader.name}</Link>
                          {trader.isCurrentUser && <span className="bg-amber-500 text-black px-1.5 text-[8px] font-black tracking-widest uppercase">YOU</span>}
                        </div>
                        <p className="text-[9px] font-mono text-muted-foreground uppercase mt-0.5 truncate">{trader.customBio || "Simulated trading participant"}</p>
                        {(trader.winStreak ?? 0) >= 2 && (
                          <span className="inline-flex items-center gap-1 text-[9px] font-mono text-amber-600 dark:text-amber-400 mt-1">
                            <Flame className="h-2.5 w-2.5" />{trader.winStreak}× Streak
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="mb-3 opacity-80"><EquitySparkline returnPct={trader.totalReturnPercent} id={`mob-${rank}`} /></div>

                    <div className="grid grid-cols-2 gap-3 pt-3 border-t border-border">
                      <div>
                        <div className="text-[9px] font-mono text-muted-foreground uppercase tracking-widest mb-0.5">[EQUITY]</div>
                        <div className="font-black font-mono text-foreground">{fmtUSD(trader.equity)}</div>
                      </div>
                      <div className="text-right">
                        <div className="text-[9px] font-mono text-muted-foreground uppercase tracking-widest mb-0.5">[RETURN]</div>
                        <div className={`font-black font-mono ${returnTone}`}>{fmtPct(trader.totalReturnPercent)}</div>
                      </div>
                    </div>

                    <div className="mt-3 pt-3 border-t border-border flex items-center justify-between">
                      <span className={`text-[10px] font-mono font-bold ${cfg.accentCls} opacity-60`}>IDX_{1500 + Math.round(trader.totalReturnPercent * 10)}</span>
                      <Link href={profileLink} onClick={() => { try { telemetryAudio.playBlip(1200); } catch {} }}
                        className={`inline-flex items-center gap-1 text-[10px] font-mono font-black uppercase ${cfg.accentCls} hover:opacity-70 transition-opacity`}>
                        <Eye className="h-3 w-3" />View Dossier<ArrowUpRight className="h-3 w-3" />
                      </Link>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>

          {/* ── DESKTOP: Silver | Gold | Bronze height drama ── */}
          <div className="hidden md:grid md:grid-cols-3 gap-4 md:items-end">
            {desktopPodiumOrder.map((trader, i) => {
              const rank = trader.rank;
              const isGold = rank === 1;
              const isSilver = rank === 2;

              const cfg = isGold
                ? { badge: "#1 CROWN_APEX", badgeCls: "bg-amber-500 text-black", borderCls: "border-amber-500/50", glowCls: "shadow-[0_0_36px_rgba(245,158,11,0.14)] dark:shadow-[0_0_36px_rgba(245,158,11,0.2)]", accentCls: "text-amber-500", lineCls: "from-amber-500/70 via-amber-400 to-amber-500/70", heightCls: "md:pb-0" }
                : isSilver
                ? { badge: "#2 SILVER_MASTER", badgeCls: "bg-sky-500 text-black", borderCls: "border-sky-500/40", glowCls: "", accentCls: "text-sky-500", lineCls: "from-sky-500/50 via-sky-400 to-sky-500/50", heightCls: "md:mb-10" }
                : { badge: "#3 BRONZE_MASTER", badgeCls: "bg-violet-500 text-white", borderCls: "border-violet-500/40", glowCls: "", accentCls: "text-violet-500", lineCls: "from-violet-500/50 via-violet-400 to-violet-500/50", heightCls: "md:mb-5" };

              const publicId = trader.publicId;
              const profileLink = publicId ? `/trader/${publicId}` : "/trade/leaderboard";
              const returnTone = pnlColor(trader.totalReturnPercent);

              return (
                <motion.div
                  key={rank}
                  initial={{ opacity: 0, y: 28 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.5, delay: i * 0.1, ease: [0.22, 1, 0.36, 1] }}
                  className={`relative border bg-card hover:bg-card/90 transition-all duration-300 ${cfg.borderCls} ${cfg.glowCls} ${cfg.heightCls} group`}
                >
                  <div className={`h-0.5 w-full bg-gradient-to-r ${cfg.lineCls}`} />
                  <div className="p-5">
                    <div className="flex items-center justify-between mb-5">
                      <span className={`px-2.5 py-0.5 text-[10px] font-mono font-black uppercase tracking-widest ${cfg.badgeCls}`}>{cfg.badge}</span>
                      {publicId && <CopyTraderIdButton traderId={publicId} />}
                    </div>

                    <div className="flex items-center gap-3.5 mb-5">
                      <div className={`relative h-14 w-14 border-2 bg-background flex items-center justify-center shrink-0 ${cfg.borderCls}`}>
                        <TraderInsigniaIcon
                          id={trader.customInsignia || (isGold ? "golden-crown" : isSilver ? "cyber-bull" : "shadow-falcon")}
                          size={32}
                          aura={trader.customThemeColor || (isGold ? "amber" : isSilver ? "cyan" : "purple")}
                        />
                        <span className={`absolute -bottom-2 -right-2 h-5 w-5 text-[9px] font-black flex items-center justify-center ${cfg.badgeCls}`}>{rank}</span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <Link href={profileLink} className={`font-black text-lg uppercase tracking-tight leading-none transition-opacity hover:opacity-70 ${cfg.accentCls}`}>{trader.name}</Link>
                          {trader.isCurrentUser && <span className="bg-amber-500 text-black px-1.5 py-0.5 text-[8px] font-black uppercase shrink-0">YOU</span>}
                        </div>
                        <p className="text-[10px] font-mono text-muted-foreground truncate mt-1 uppercase">{trader.customBio || "Simulated trading participant"}</p>
                        {(trader.winStreak ?? 0) >= 2 && (
                          <span className="mt-1.5 inline-flex items-center gap-1 text-[9px] font-mono text-amber-600 dark:text-amber-400">
                            <Flame className="h-2.5 w-2.5" />{trader.winStreak}× Win Streak
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="mb-4 opacity-80"><EquitySparkline returnPct={trader.totalReturnPercent} id={`desk-${rank}`} /></div>

                    <div className="grid grid-cols-2 gap-3 pt-3.5 border-t border-border">
                      <div>
                        <div className="text-[9px] font-mono text-muted-foreground uppercase tracking-widest mb-1">[EQUITY]</div>
                        <div className="text-base font-black font-mono text-foreground">{fmtUSD(trader.equity)}</div>
                      </div>
                      <div className="text-right">
                        <div className="text-[9px] font-mono text-muted-foreground uppercase tracking-widest mb-1">[RETURN]</div>
                        <div className={`text-base font-black font-mono ${returnTone}`}>{fmtPct(trader.totalReturnPercent)}</div>
                      </div>
                    </div>

                    <div className="mt-4 pt-3 border-t border-border flex items-center justify-between">
                      <span className={`text-[10px] font-mono font-bold ${cfg.accentCls} opacity-60`}>IDX_{1500 + Math.round(trader.totalReturnPercent * 10)}</span>
                      <Link href={profileLink} onClick={() => { try { telemetryAudio.playBlip(1200); } catch {} }}
                        className={`inline-flex items-center gap-1.5 text-[10px] font-mono font-black uppercase ${cfg.accentCls} hover:opacity-70 transition-opacity`}>
                        <Eye className="h-3 w-3" />View Dossier<ArrowUpRight className="h-3 w-3" />
                      </Link>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </section>
      )}

      {/* ══════════════════════════════════════════════════════════════
          § 3  ASTONISHING CTA PITCH — unauthenticated only
      ══════════════════════════════════════════════════════════════ */}
      {!isAuthenticated && (
        <section ref={ctaRef} className="py-16 border-b border-border relative overflow-hidden">
          {/* Background drama */}
          <div className="pointer-events-none absolute inset-0">
            <motion.div
              animate={{ opacity: [0.04, 0.09, 0.04], scale: [1, 1.05, 1] }}
              transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
              className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-[600px] w-[600px] rounded-full bg-amber-500/10 dark:bg-amber-500/15 blur-[120px]"
            />
          </div>

          <div className="relative z-10">
            {/* Giant hook headline */}
            <div className="text-center mb-14">
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={ctaInView ? { opacity: 1, y: 0 } : {}}
                transition={{ duration: 0.5 }}
                className="inline-flex items-center gap-2 px-3 py-1 border border-amber-500/30 bg-amber-500/8 text-amber-600 dark:text-amber-400 text-[10px] font-mono font-bold uppercase tracking-widest mb-6"
              >
                <Activity className="h-3 w-3" />
                Open to everyone. Respected by none who haven&apos;t earned it.
              </motion.div>

              <motion.h2
                initial={{ opacity: 0, y: 24 }}
                animate={ctaInView ? { opacity: 1, y: 0 } : {}}
                transition={{ duration: 0.55, delay: 0.1 }}
                className="text-4xl sm:text-5xl lg:text-6xl font-black text-foreground uppercase tracking-tight leading-[1.05] mb-5"
              >
                Your strategy,{" "}
                <span className="relative inline-block">
                  <span className="text-amber-500">on record.</span>
                  <motion.span
                    initial={{ scaleX: 0 }}
                    animate={ctaInView ? { scaleX: 1 } : {}}
                    transition={{ duration: 0.55, delay: 0.6, ease: [0.22, 1, 0.36, 1] }}
                    className="absolute -bottom-1 left-0 right-0 h-0.5 bg-amber-500/60 origin-left"
                  />
                </span>
              </motion.h2>

              <motion.p
                initial={{ opacity: 0, y: 10 }}
                animate={ctaInView ? { opacity: 1, y: 0 } : {}}
                transition={{ duration: 0.4, delay: 0.22 }}
                className="text-sm sm:text-base text-muted-foreground max-w-lg mx-auto leading-relaxed"
              >
                No screenshots. No hypotheticals. Every trade logged against live market data,
                assigned a public ID, and ranked in real time. Back your edge — or stay quiet.
              </motion.p>
            </div>

            {/* Live proof numbers — borderless dashboard strip */}
            <div className="flex flex-col sm:flex-row items-center justify-center gap-10 sm:gap-16 mb-20 relative z-10">
              <StatOrb label="Active traders" value={`${totalTraders}`} sub="Accounts with live records" color="amber" />
              <div className="hidden sm:block w-px h-16 bg-border" />
              <StatOrb label="Capital tracked" value={`$${Math.round(totalVolume / 1000)}K`} sub="Simulated portfolio value" color="emerald" />
              <div className="hidden sm:block w-px h-16 bg-border" />
              <StatOrb label="Public profiles" value={`${initialLeaderboard.filter(t => t.publicId).length}`} sub="Searchable by TRD-ID" color="sky" />
            </div>

            {/* Feature list - Borderless, Editorial Timeline */}
            <div className="max-w-4xl mx-auto mb-20 relative z-10">
              {/* Vertical connecting line */}
              <div className="absolute left-[27px] md:left-1/2 top-4 bottom-4 w-px bg-gradient-to-b from-transparent via-border to-transparent hidden sm:block" />
              
              <div className="flex flex-col gap-10 md:gap-16">
                {PITCH_TILES.map((tile, i) => {
                  const isEven = i % 2 === 0;
                  return (
                    <motion.div
                      key={tile.headline}
                      initial={{ opacity: 0, y: 24 }}
                      animate={ctaInView ? { opacity: 1, y: 0 } : {}}
                      transition={{ duration: 0.5, delay: 0.15 + i * 0.1 }}
                      className={`flex flex-col sm:flex-row items-start sm:items-center gap-6 sm:gap-12 w-full ${
                        isEven ? "sm:flex-row" : "sm:flex-row-reverse"
                      }`}
                    >
                      {/* Empty space for alternating layout */}
                      <div className="hidden md:block flex-1" />
                      
                      {/* Icon Node */}
                      <div className="relative z-10 shrink-0">
                        <div className={`h-14 w-14 rounded-full flex items-center justify-center border-4 border-background ${
                          tile.color === "amber" ? "bg-amber-500/10 text-amber-500"
                          : tile.color === "sky" ? "bg-sky-500/10 text-sky-500"
                          : "bg-emerald-500/10 text-emerald-500"
                        }`}>
                           <tile.icon className="h-6 w-6" />
                        </div>
                      </div>

                      {/* Content */}
                      <div className={`flex-1 md:w-1/2 ${isEven ? "sm:text-left" : "sm:text-right"}`}>
                        <div className="font-black text-xl text-foreground uppercase tracking-tight mb-1.5">{tile.headline}</div>
                        <div className="text-sm text-muted-foreground leading-relaxed">{tile.body}</div>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            </div>

            {/* Final CTA block — the real landing moment */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={ctaInView ? { opacity: 1, y: 0 } : {}}
              transition={{ duration: 0.5, delay: 0.5 }}
              className="relative border border-amber-500/20 dark:border-amber-500/15 bg-gradient-to-br from-amber-500/5 via-card to-card overflow-hidden"
            >
              {/* Corner accent */}
              <div className="absolute top-0 left-0 h-20 w-20 bg-amber-500/10 blur-2xl rounded-br-full pointer-events-none" />
              <div className="absolute bottom-0 right-0 h-20 w-20 bg-amber-500/8 blur-2xl rounded-tl-full pointer-events-none" />

              <div className="relative z-10 flex flex-col lg:flex-row items-center gap-8 p-8 sm:p-10">
                {/* Left copy */}
                <div className="flex-1 text-center lg:text-left">
                  <div className="text-3xl sm:text-4xl font-black text-foreground uppercase tracking-tight leading-tight mb-3">
                    Your name should be{" "}
                    <span className="text-amber-500">on this board.</span>
                  </div>
                  <p className="text-sm text-muted-foreground leading-relaxed max-w-md">
                    Set up in 60 seconds. Free, always. No real capital needed.
                    Your trades run against live market data — results are permanent and public.
                  </p>
                  {/* Trust signals */}
                  <div className="flex flex-wrap gap-4 mt-5 justify-center lg:justify-start">
                    {["Free account", "Live market data", "Verified returns", "Public TRD-ID"].map((s) => (
                      <span key={s} className="inline-flex items-center gap-1.5 text-[11px] font-mono text-muted-foreground">
                        <span className="h-1 w-1 rounded-full bg-emerald-500" />
                        {s}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Right CTA buttons */}
                <div className="flex flex-col gap-3 items-center lg:items-end shrink-0">
                  <motion.div whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}>
                    <Link
                      href="/sign-up"
                      className="inline-flex items-center gap-2.5 px-8 py-4 bg-amber-500 hover:bg-amber-400 text-black font-black text-base uppercase tracking-widest transition-colors shadow-[0_4px_40px_rgba(245,158,11,0.35)] hover:shadow-[0_4px_60px_rgba(245,158,11,0.5)]"
                    >
                      Get on the board
                      <ArrowUpRight className="h-5 w-5" />
                    </Link>
                  </motion.div>
                  <Link
                    href="/sign-in"
                    className="inline-flex items-center gap-1.5 text-sm font-mono text-muted-foreground hover:text-foreground transition-colors"
                  >
                    I already have an account <ChevronRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            </motion.div>
          </div>
        </section>
      )}

      {/* ══════════════════════════════════════════════════════════════
          § 4  SEARCH & DATA MATRIX
      ══════════════════════════════════════════════════════════════ */}
      <section className="py-8">
        <div className="space-y-5">
          {/* Section header */}
          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.3 }}
            className="flex items-center justify-between border-b border-border pb-3"
          >
            <div className="flex items-center gap-2.5">
              <BarChart3 className="h-4 w-4 text-amber-500" />
              <div>
                <h3 className="text-xs font-black text-foreground uppercase tracking-widest">Full Rankings</h3>
                <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-widest mt-0.5">
                  {filteredTraders.length} / {totalTraders} desks
                </p>
              </div>
            </div>
            <span className="hidden sm:block text-[10px] font-mono text-muted-foreground/50 uppercase tracking-widest">DATA_MATRIX_ACTIVE</span>
          </motion.div>

          {/* Search + filter row */}
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search trader or TRD-ID..."
                className="w-full pl-9 pr-4 py-2 text-sm border border-border bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-amber-500/50 focus:ring-1 focus:ring-amber-500/20 font-mono transition-all"
              />
              {searchQuery && (
                <button type="button" onClick={() => setSearchQuery("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer transition-colors text-sm">
                  ✕
                </button>
              )}
            </div>

            <div className="flex items-stretch border border-border bg-background overflow-hidden divide-x divide-border shrink-0">
              {(["all", "apex", "streak", "positive"] as FilterChip[]).map((chip) => {
                const labels: Record<FilterChip, string> = { all: "All", apex: "Apex", streak: "Streaks", positive: "+ Return" };
                const active = activeFilter === chip;
                return (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => handleChipClick(chip)}
                    className={`px-4 py-2 text-[11px] font-mono font-bold uppercase tracking-widest whitespace-nowrap transition-all cursor-pointer ${
                      active ? "bg-amber-500/10 text-amber-600 dark:text-amber-400" : "text-muted-foreground hover:text-foreground hover:bg-muted/40"
                    }`}
                  >
                    {labels[chip]}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Exact match */}
          <AnimatePresence>
            {exactIdMatch && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="overflow-hidden"
              >
                <div className="p-3.5 border border-amber-500/40 bg-amber-500/8 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <Zap className="h-4 w-4 text-amber-500 shrink-0" />
                    <div className="text-xs font-mono">
                      <span className="font-black text-amber-600 dark:text-amber-400 uppercase tracking-widest mr-2">Exact match:</span>
                      <span className="font-bold text-foreground mr-2">{exactIdMatch.name}</span>
                      <span className="text-muted-foreground">[{exactIdMatch.publicId}]</span>
                    </div>
                  </div>
                  <Link href={`/trader/${exactIdMatch.publicId}`}
                    className="inline-flex items-center gap-2 px-3.5 py-1.5 bg-amber-500 hover:bg-amber-400 text-black text-[11px] font-mono font-black uppercase tracking-widest transition-colors shrink-0">
                    <Eye className="h-3 w-3" />Inspect Dossier
                  </Link>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Empty state */}
          {filteredTraders.length === 0 ? (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="py-16 text-center border border-border bg-muted/10">
              <Search className="h-7 w-7 text-muted-foreground/30 mx-auto mb-3" />
              <p className="text-sm font-bold text-muted-foreground uppercase tracking-wide">No traders found</p>
              <p className="text-xs text-muted-foreground/60 font-mono mt-1">Adjust search or filter</p>
            </motion.div>
          ) : (
            <>
              {/* Mobile cards */}
              <div className="block sm:hidden space-y-2.5">
                {filteredTraders.map((t, idx) => {
                  const publicId = t.publicId;
                  const profileLink = publicId ? `/trader/${publicId}` : "/trade/leaderboard";
                  const returnTone = pnlColor(t.totalReturnPercent);
                  return (
                    <motion.div
                      key={t.rank}
                      initial={{ opacity: 0, x: -10 }}
                      whileInView={{ opacity: 1, x: 0 }}
                      viewport={{ once: true }}
                      transition={{ duration: 0.2, delay: Math.min(idx * 0.03, 0.3) }}
                      className={`flex items-center gap-3 py-3 border-b border-border/60 last:border-0 transition-colors ${t.isCurrentUser ? "bg-amber-500/[0.06] px-3 -mx-3 rounded-lg" : ""}`}
                    >
                      <div className="w-6 flex justify-center shrink-0">
                        <RankIcon rank={t.rank} />
                      </div>
                      <div className={`h-9 w-9 rounded-full flex items-center justify-center shrink-0 border ${t.rank === 1 ? "border-amber-500/40 bg-amber-500/10" : t.rank === 2 ? "border-sky-500/40 bg-sky-500/10" : t.rank === 3 ? "border-violet-500/40 bg-violet-500/10" : "border-border bg-muted/30"}`}>
                        <TraderInsigniaIcon id={t.customInsignia || "shadow-falcon"} size={18} aura={t.customThemeColor} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 mb-0.5">
                          <Link href={profileLink} className={`font-black text-sm truncate uppercase tracking-tight ${t.rank === 1 ? "text-amber-500" : t.rank === 2 ? "text-sky-500" : t.rank === 3 ? "text-violet-500" : "text-foreground"}`}>{t.name}</Link>
                          {t.isCurrentUser && <span className="bg-amber-500 text-black px-1.5 py-0.5 text-[8px] font-black uppercase rounded-sm shrink-0">YOU</span>}
                        </div>
                        <div className="flex items-center gap-2.5 text-[10px] font-mono">
                          <span className="text-muted-foreground">{fmtUSD(t.equity)}</span>
                          <span className={`font-bold ${returnTone}`}>{fmtPct(t.totalReturnPercent)}</span>
                          {(t.winStreak ?? 0) >= 2 && (
                            <span className="text-amber-500 font-bold inline-flex items-center gap-0.5">
                              <Flame className="h-2.5 w-2.5" />{t.winStreak}
                            </span>
                          )}
                        </div>
                      </div>
                      <Link href={profileLink} className="p-2 -mr-2 text-muted-foreground hover:text-foreground shrink-0 transition-colors">
                        <ChevronRight className="h-4 w-4" />
                      </Link>
                    </motion.div>
                  );
                })}
              </div>

              {/* Desktop table */}
              <div className="hidden sm:block border border-border overflow-hidden">
                <Table headers={["Rank", "Trader", "Public ID", "Equity", "Return", "Perf. Index", "Action"]}>
                  {filteredTraders.map((t, idx) => {
                    const publicId = t.publicId;
                    const profileLink = publicId ? `/trader/${publicId}` : "/trade/leaderboard";
                    const returnTone = pnlColor(t.totalReturnPercent);
                    return (
                      <motion.tr
                        key={t.rank}
                        initial={{ opacity: 0, x: -8 }}
                        whileInView={{ opacity: 1, x: 0 }}
                        viewport={{ once: true, margin: "-40px" }}
                        transition={{ duration: 0.2, delay: Math.min(idx * 0.04, 0.5) }}
                        className={`border-t border-border transition-colors hover:bg-muted/40 group ${
                          t.isCurrentUser ? "bg-amber-500/[0.04] border-l-2 border-l-amber-500 hover:bg-amber-500/[0.07]" : "border-l-2 border-l-transparent"
                        }`}
                      >
                        <Td className="w-14"><RankIcon rank={t.rank} /></Td>

                        <Td>
                          <div className="flex items-center gap-3">
                            <div className={`h-9 w-9 border-2 flex items-center justify-center shrink-0 ${
                              t.rank === 1 ? "border-amber-500/40 bg-amber-500/5" : t.rank === 2 ? "border-sky-500/30 bg-sky-500/5" : t.rank === 3 ? "border-violet-500/30 bg-violet-500/5" : "border-border bg-muted/30"
                            }`}>
                              <TraderInsigniaIcon
                                id={t.customInsignia || (t.rank === 1 ? "golden-crown" : t.rank === 2 ? "cyber-bull" : "shadow-falcon")}
                                size={20} aura={t.customThemeColor}
                              />
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <Link href={profileLink} className={`font-black uppercase tracking-tight text-sm transition-colors ${
                                  t.rank === 1 ? "text-amber-500" : t.rank === 2 ? "text-sky-500" : t.rank === 3 ? "text-violet-500" : "text-foreground hover:text-amber-500"
                                }`}>{t.name}</Link>
                                {t.isCurrentUser && <span className="bg-amber-500 text-black px-1.5 text-[9px] font-black tracking-widest uppercase shrink-0">YOU</span>}
                              </div>
                              {t.customBio && <div className="text-[9px] font-mono text-muted-foreground uppercase tracking-wide truncate max-w-[200px]">{t.customBio}</div>}
                            </div>
                          </div>
                        </Td>

                        <Td>{publicId && <CopyTraderIdButton traderId={publicId} />}</Td>

                        <Td mono className="font-bold text-foreground">{fmtUSD(t.equity)}</Td>

                        <Td mono className={`font-black ${returnTone}`}>
                          <span className="flex items-center gap-1">
                            <TrendingUp className={`h-3 w-3 shrink-0 ${t.totalReturnPercent < 0 ? "rotate-180" : ""}`} />
                            {fmtPct(t.totalReturnPercent)}
                          </span>
                        </Td>

                        <Td mono>
                          <div className="flex items-center gap-2">
                            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 border text-[10px] font-mono font-bold uppercase tracking-widest transition-colors ${
                              t.totalReturnPercent > 0 ? "border-amber-500/30 text-amber-600 dark:text-amber-400 bg-amber-500/5" : "border-border text-muted-foreground"
                            }`}>
                              <Activity className="h-3 w-3 shrink-0" />
                              IDX_{1500 + Math.round(t.totalReturnPercent * 10)}
                            </span>
                            {(t.winStreak ?? 0) >= 2 && (
                              <span className="text-amber-500 text-[9px] font-mono font-bold inline-flex items-center gap-0.5 border border-amber-500/30 bg-amber-500/8 px-1.5 py-1">
                                <Flame className="h-2.5 w-2.5" />{t.winStreak}
                              </span>
                            )}
                          </div>
                        </Td>

                        <Td>
                          <Link href={profileLink}
                            onClick={() => { try { telemetryAudio.playBlip(1200); } catch {} }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-border hover:border-amber-500/50 hover:text-amber-600 dark:hover:text-amber-400 text-[11px] font-mono font-bold tracking-widest uppercase text-muted-foreground transition-all"
                          >
                            <Eye className="h-3 w-3" />Inspect
                          </Link>
                        </Td>
                      </motion.tr>
                    );
                  })}
                </Table>
              </div>
            </>
          )}
        </div>
      </section>

    </div>
  );
}
