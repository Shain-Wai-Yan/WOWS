"use client";

import React from "react";
import type { TraderInsigniaId, TraderThemeColor } from "@/lib/paper-trading/types";

export interface InsigniaDefinition {
  id: TraderInsigniaId;
  name: string;
  tagline: string;
  category: "Aggressive" | "Precision" | "Strategic" | "Elite";
  defaultAura: TraderThemeColor;
  collection?: string;
}

const LEGACY_IDS = [
  "golden-crown", "cyber-bull", "shadow-falcon", "quantum-phoenix", 
  "cyber-shield", "diamond-hands", "lightning-bolt", "samurai-blade", 
  "tactical-crosshair", "crypto-dragon", "stealth-viper", "trident-poseidon"
];

const generateAvatars = (): InsigniaDefinition[] => {
  const avatars: InsigniaDefinition[] = [];
  const categories: ("Aggressive" | "Precision" | "Strategic" | "Elite")[] = ["Aggressive", "Precision", "Strategic", "Elite"];
  const auras: TraderThemeColor[] = ["amber", "emerald", "cyan", "rose", "purple"];
  // Mix of styles to provide variety (masculine/feminine/cute/animals/robots)
  const collections = ["micah", "adventurer", "bottts", "miniavs"];
  
  for (let i = 0; i < 100; i++) {
    const isLegacy = i < LEGACY_IDS.length;
    // First 12 are legacy, then we split remaining 88 between male/female deterministically via seed names
    const id = isLegacy ? LEGACY_IDS[i] : (i < 56 ? `trader-m-${i}` : `trader-f-${i}`);
    const collection = isLegacy ? "micah" : collections[i % collections.length];
    
    avatars.push({
      id,
      name: `Avatar ${i + 1}`,
      tagline: "Dedicated market participant.",
      category: categories[i % categories.length],
      defaultAura: auras[i % auras.length],
      collection,
    });
  }
  return avatars;
};

export const INSIGNIA_CATALOG: InsigniaDefinition[] = generateAvatars();

export const THEME_COLOR_MAP: Record<TraderThemeColor, {
  color: string;
  glow: string;
  border: string;
  bg: string;
  text: string;
}> = {
  amber: {
    color: "#f59e0b",
    glow: "rgba(245, 158, 11, 0.4)",
    border: "border-amber-500/40",
    bg: "bg-amber-500/10",
    text: "text-amber-600 dark:text-amber-400",
  },
  emerald: {
    color: "#10b981",
    glow: "rgba(16, 185, 129, 0.4)",
    border: "border-emerald-500/40",
    bg: "bg-emerald-500/10",
    text: "text-emerald-600 dark:text-emerald-400",
  },
  cyan: {
    color: "#06b6d4",
    glow: "rgba(6, 182, 212, 0.4)",
    border: "border-cyan-500/40",
    bg: "bg-cyan-500/10",
    text: "text-cyan-600 dark:text-cyan-400",
  },
  rose: {
    color: "#f43f5e",
    glow: "rgba(244, 63, 94, 0.4)",
    border: "border-rose-500/40",
    bg: "bg-rose-500/10",
    text: "text-rose-600 dark:text-rose-400",
  },
  purple: {
    color: "#a855f7",
    glow: "rgba(168, 85, 247, 0.4)",
    border: "border-purple-500/40",
    bg: "bg-purple-500/10",
    text: "text-purple-600 dark:text-purple-400",
  },
  blue: {
    color: "#3b82f6",
    glow: "rgba(59, 130, 246, 0.4)",
    border: "border-blue-500/40",
    bg: "bg-blue-500/10",
    text: "text-blue-600 dark:text-blue-400",
  },
  orange: {
    color: "#f97316",
    glow: "rgba(249, 115, 22, 0.4)",
    border: "border-orange-500/40",
    bg: "bg-orange-500/10",
    text: "text-orange-600 dark:text-orange-400",
  },
  pink: {
    color: "#ec4899",
    glow: "rgba(236, 72, 153, 0.4)",
    border: "border-pink-500/40",
    bg: "bg-pink-500/10",
    text: "text-pink-600 dark:text-pink-400",
  },
  teal: {
    color: "#14b8a6",
    glow: "rgba(20, 184, 166, 0.4)",
    border: "border-teal-500/40",
    bg: "bg-teal-500/10",
    text: "text-teal-600 dark:text-teal-400",
  },
  slate: {
    color: "#64748b",
    glow: "rgba(100, 116, 139, 0.4)",
    border: "border-slate-500/40",
    bg: "bg-slate-500/10",
    text: "text-slate-600 dark:text-slate-400",
  },
};

interface InsigniaIconProps {
  id?: TraderInsigniaId | string;
  size?: number;
  className?: string;
  aura?: TraderThemeColor;
}

export function TraderInsigniaIcon({
  id = "golden-crown",
  size = 24,
  className = "",
  aura,
}: InsigniaIconProps) {
  const meta = INSIGNIA_CATALOG.find((item) => item.id === id) || INSIGNIA_CATALOG[0];
  const activeAura = aura || meta.defaultAura;
  const theme = THEME_COLOR_MAP[activeAura] ?? THEME_COLOR_MAP.emerald;

  const collection = meta.collection || "micah";
  const avatarUrl = `https://api.dicebear.com/9.x/${collection}/svg?seed=${id}&backgroundColor=transparent`;

  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center rounded-full overflow-hidden select-none transition-transform ${className}`}
      style={{
        width: size,
        height: size,
        backgroundColor: `${theme.color}1a`,
        boxShadow: `inset 0 0 0 1px ${theme.color}40`,
      }}
      title={meta.name}
    >
      <span className="absolute inset-0 flex items-center justify-center text-[0.32em] font-bold uppercase" style={{ color: theme.color }} aria-hidden="true">
        {meta.name.slice(0, 2)}
      </span>
      {/* Remote SVG avatars intentionally bypass Next image optimization; the
          optimizer is closed to arbitrary remote hosts in next.config.ts. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={avatarUrl}
        alt={`${meta.name} Avatar`}
        className="relative h-full w-full object-cover pointer-events-none"
        style={{ transform: collection === "micah" ? "scale(1.15) translateY(5%)" : "scale(1.1)" }}
        onError={(event) => { event.currentTarget.style.display = "none"; }}
      />
    </div>
  );
}
