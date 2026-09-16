"use client";

import React, { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  Share2,
  Copy,
  Check,
  Crown,
  Trophy,
  ShieldCheck,
  Flame,
  ExternalLink,
} from "lucide-react";
import type { TraderProfileData } from "@/lib/paper-trading/types";
import { fmtUSD, fmtPct } from "@/components/trade/format";
import { SITE_URL } from "@/lib/seo";

interface ShareableTraderCardModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profile: TraderProfileData;
}

export default function ShareableTraderCardModal({
  open,
  onOpenChange,
  profile,
}: ShareableTraderCardModalProps) {
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedText, setCopiedText] = useState(false);

  const { name, rank, equity, totalReturnPercent, gamified } = profile;
  const { tier, level, winStreak, playstyle } = gamified;
  const rating = gamified.performanceRating;
  const winRate = profile.aggregates.winRate;
  const winRateLabel = winRate == null ? "—" : `${winRate.toFixed(1)}%`;

  const shortId = profile.publicId;
  const displayId = shortId.toUpperCase().replace("_", "-");

  const shareUrl = typeof window !== "undefined"
    ? `${window.location.origin}/trader/${shortId}`
    : `${SITE_URL}/trader/${shortId}`;

  const shareText = `📊 WOWS Trading Desk Record:\n` +
    `Trader: ${name} (Rank #${rank} • ${tier.name})\n` +
    `ID: ${displayId}\n` +
    `📈 Return: ${fmtPct(totalReturnPercent)} | Equity: ${fmtUSD(equity)}\n` +
    `🎯 Win Rate: ${winRateLabel} | Strategy: ${playstyle.title}\n\n` +
    `Can you beat their record?\n${shareUrl}`;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setCopiedLink(false);
    }
  };

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopiedText(true);
      setTimeout(() => setCopiedText(false), 2000);
    } catch {
      setCopiedText(false);
    }
  };

  const handleShareTwitter = () => {
    const tweetText = `Inspecting ${name}'s simulated aggregate record on @wows_app Leaderboard!\n\n` +
      `🏆 Rank: #${rank} (${tier.name})\n` +
      `⚡ Return: ${fmtPct(totalReturnPercent)}\n` +
      `🎯 Win Rate: ${winRateLabel}\n` +
      `📊 Strategy: ${playstyle.title}\n\n` +
      `Can you beat their record?`;
    const tweetUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(tweetText)}&url=${encodeURIComponent(shareUrl)}`;
    window.open(tweetUrl, "_blank");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[360px] w-[calc(100vw-1.5rem)] bg-surface-1 border-hairline p-4 sm:p-5 shadow-2xl max-h-[92vh] overflow-y-auto rounded-2xl">
        <DialogHeader className="border-b border-hairline pb-3">
          <DialogTitle className="flex items-center gap-2 text-base sm:text-lg font-black text-foreground pr-6">
            <Share2 className="h-5 w-5 text-amber-400" />
            Trader Performance Card
          </DialogTitle>
          <div className="flex items-center justify-between mt-1">
            <DialogDescription className="text-xs text-zinc-400 text-left">
              Share this aggregate simulated trading performance card.
            </DialogDescription>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-surface-2 border border-hairline text-zinc-400 shrink-0">
              {displayId}
            </span>
          </div>
        </DialogHeader>

        {/* Visual Holographic Card */}
        <div className="my-3 relative overflow-hidden rounded-2xl border border-amber-500/40 bg-zinc-950 p-4 shadow-2xl text-white">
          {/* Subtle grid scanlines overlay */}
          <div className="absolute inset-0 bg-[linear-gradient(to_bottom,transparent_50%,rgba(0,0,0,0.5)_51%)] bg-[length:100%_4px] pointer-events-none opacity-30" />

          {/* Ambient Glows */}
          <div className="absolute -top-12 -right-12 h-36 w-36 rounded-full bg-amber-500/20 blur-2xl pointer-events-none" />
          <div className="absolute -bottom-12 -left-12 h-36 w-36 rounded-full bg-cyan-500/20 blur-2xl pointer-events-none" />

          {/* Top Bar inside Card */}
          <div className="relative z-10 flex items-center justify-between pb-3 border-b border-zinc-800">
            <div className="flex items-center gap-1.5">
              <div className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-[10px] font-mono font-black tracking-widest text-zinc-400 uppercase">
                WOWS DESK // PERFORMANCE RECORD
              </span>
            </div>
            <div className="flex items-center gap-1 text-[10px] font-mono text-amber-400 bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 rounded-none font-bold">
              <ShieldCheck className="h-3 w-3" />
              VERIFIED
            </div>
          </div>

          {/* Trader Identity */}
          <div className="relative z-10 my-4 flex items-center justify-between">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-2xl font-black tracking-tight text-white font-sans">
                  {name}
                </h3>
                <span className="text-xs font-mono font-bold px-1.5 py-0.5 rounded-none bg-zinc-800 text-amber-400 border border-zinc-700">
                  LVL {level}
                </span>
              </div>
              <div className="text-xs text-zinc-400 font-mono mt-0.5 flex items-center gap-2">
                <span className="text-amber-400 font-bold">{tier.name}</span>
                <span>•</span>
                <span>{playstyle.title}</span>
              </div>
            </div>

            {/* Rank Shield */}
            <div className="flex flex-col items-center justify-center h-14 w-14 rounded-none bg-gradient-to-br from-amber-500 to-yellow-600 shadow-lg text-ink font-black">
              {rank === 1 ? <Crown className="h-5 w-5" /> : <Trophy className="h-5 w-5" />}
              <span className="text-xs font-mono">#{rank}</span>
            </div>
          </div>

          {/* Key Performance Metrics inside Card */}
          <div className="relative z-10 grid grid-cols-3 gap-2 p-3 rounded-none bg-zinc-900/90 border border-zinc-800/90">
            <div>
              <div className="text-[9px] uppercase font-mono text-zinc-500 font-semibold">Total Return</div>
              <div className={`text-base font-black font-mono mt-0.5 ${totalReturnPercent >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                {fmtPct(totalReturnPercent)}
              </div>
            </div>

            <div>
              <div className="text-[9px] uppercase font-mono text-zinc-500 font-semibold">Win Rate</div>
              <div className="text-base font-black font-mono text-white mt-0.5">
                {winRateLabel}
              </div>
            </div>

            <div>
              <div className="text-[9px] uppercase font-mono text-zinc-500 font-semibold">Equity</div>
              <div className="text-base font-black font-mono text-amber-400 mt-0.5 truncate">
                {fmtUSD(equity)}
              </div>
            </div>
          </div>

          {/* Card Footer Bar */}
          <div className="relative z-10 mt-3 pt-2.5 border-t border-zinc-800/80 flex items-center justify-between text-[10px] font-mono text-zinc-500">
            <span>PERFORMANCE INDEX: {rating}</span>
            {winStreak >= 2 ? (
              <span className="text-orange-400 font-bold flex items-center gap-1">
                <Flame className="h-3 w-3" /> {winStreak} WIN STREAK
              </span>
            ) : (
              <span>wows.market/trade</span>
            )}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="space-y-2 mt-2">
          <div className="grid grid-cols-2 gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleCopyLink}
              className="w-full gap-1.5 text-xs font-mono bg-surface-2 border-hairline hover:bg-surface-3 rounded-none"
            >
              {copiedLink ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedLink ? "Link Copied!" : "Copy URL"}
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={handleCopyText}
              className="w-full gap-1.5 text-xs font-mono bg-surface-2 border-hairline hover:bg-surface-3 rounded-none"
            >
              {copiedText ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedText ? "Stats Copied!" : "Copy Summary"}
            </Button>
          </div>

          <Button
            onClick={handleShareTwitter}
            size="sm"
            className="w-full gap-2 text-xs font-bold bg-black text-white hover:bg-zinc-800 border border-zinc-700 shadow-md rounded-none"
          >
            <span>Share on X (Twitter)</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
