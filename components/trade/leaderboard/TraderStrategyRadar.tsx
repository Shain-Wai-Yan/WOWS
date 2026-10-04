"use client";

import React, { useState } from "react";
import { Crosshair, Shield, Flame, Activity, Zap, Layers, Sparkles } from "lucide-react";
import type { PlaystyleAttributes } from "@/lib/paper-trading/types";

interface TraderStrategyRadarProps {
  attributes: PlaystyleAttributes;
  title: string;
  description: string;
}

const AXIS_CONFIG = [
  { key: "conviction", label: "Conviction", short: "CON", icon: Flame, color: "#f97316" },
  { key: "precision", label: "Precision", short: "PRC", icon: Crosshair, color: "#eab308" },
  { key: "discipline", label: "Discipline", short: "DSC", icon: Shield, color: "#10b981" },
  { key: "volume", label: "Activity", short: "ACT", icon: Activity, color: "#06b6d4" },
  { key: "consistency", label: "Consistency", short: "CST", icon: Zap, color: "#8b5cf6" },
  { key: "diversification", label: "Diversification", short: "DIV", icon: Layers, color: "#ec4899" },
] as const;

export default function TraderStrategyRadar({
  attributes,
  title,
  description,
}: TraderStrategyRadarProps) {
  const [hoveredAxis, setHoveredAxis] = useState<string | null>(null);

  // Radar geometry
  const size = 300;
  const center = size / 2;
  const radius = 100;
  const levels = [0.25, 0.5, 0.75, 1.0];
  const angleStep = (Math.PI * 2) / 6;

  // Calculate polygon points for an attribute set or level ring
  const getCoordinates = (index: number, valPercent: number) => {
    const angle = index * angleStep - Math.PI / 2;
    const r = radius * (valPercent / 100);
    const x = center + r * Math.cos(angle);
    const y = center + r * Math.sin(angle);
    return { x, y };
  };

  // Build the stat polygon path
  const statPoints = AXIS_CONFIG.map((axis, i) => {
    const val = attributes[axis.key as keyof PlaystyleAttributes] ?? 0;
    const { x, y } = getCoordinates(i, val);
    return `${x},${y}`;
  }).join(" ");

  return (
    <div className="neu-card rounded-2xl sm:rounded-3xl border border-[var(--neu-rim)] bg-[var(--neu-surface)] p-5 sm:p-6 shadow-sm flex flex-col justify-between h-full">
      {/* ── Header ── */}
      <div className="border-b border-[var(--neu-rim-dark)]/25 pb-3.5 mb-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] sm:text-[11px] font-mono uppercase tracking-wider text-text-muted font-bold">
            Tactical Execution Matrix
          </span>
          <span className="px-2.5 py-0.5 rounded-lg border border-purple-500/30 bg-purple-500/10 text-purple-400 text-[10px] font-mono font-bold shrink-0">
            6-AXIS RADAR
          </span>
        </div>
        <h3 className="text-sm sm:text-base font-bold text-text-primary flex items-center gap-1.5 mt-1.5 min-w-0">
          <Sparkles className="h-4 w-4 text-amber-500 shrink-0" />
          <span className="truncate">{title}</span>
        </h3>
      </div>

      {/* ── Radar SVG Display ── */}
      <div className="relative flex items-center justify-center py-1 max-w-full overflow-hidden">
        <svg
          viewBox={`0 0 ${size} ${size}`}
          width={size}
          height={size}
          className="overflow-visible select-none max-w-full h-auto max-h-[250px] sm:max-h-[280px]"
          aria-label="Playstyle Radar Chart"
        >
          <defs>
            {/* Holographic Glowing Polygon Gradient */}
            <linearGradient id="radarGradient" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.45" />
              <stop offset="50%" stopColor="#06b6d4" stopOpacity="0.35" />
              <stop offset="100%" stopColor="#10b981" stopOpacity="0.45" />
            </linearGradient>
          </defs>

          {/* Concentric Hexagon Background Rings */}
          {levels.map((lvl) => {
            const ringPoints = AXIS_CONFIG.map((_, i) => {
              const { x, y } = getCoordinates(i, lvl * 100);
              return `${x},${y}`;
            }).join(" ");
            const isOuter = lvl === 1.0;
            return (
              <polygon
                key={lvl}
                points={ringPoints}
                fill="transparent"
                stroke="currentColor"
                strokeWidth={isOuter ? "1.5" : "1"}
                className={isOuter ? "text-text-muted/40" : "text-text-muted/20"}
                strokeDasharray={isOuter ? undefined : "3 3"}
              />
            );
          })}

          {/* Radiating Axis Spokes */}
          {AXIS_CONFIG.map((_, i) => {
            const { x, y } = getCoordinates(i, 100);
            return (
              <line
                key={i}
                x1={center}
                y1={center}
                x2={x}
                y2={y}
                stroke="currentColor"
                strokeWidth="1"
                className="text-text-muted/25"
              />
            );
          })}

          {/* Glowing Stat Polygon Area */}
          <polygon
            points={statPoints}
            fill="url(#radarGradient)"
            stroke="#f59e0b"
            strokeWidth="2.5"
            className="transition-all duration-700 ease-out drop-shadow-[0_0_12px_rgba(245,158,11,0.3)]"
          />

          {/* Stat Points & Interactive Vertices */}
          {AXIS_CONFIG.map((axis, i) => {
            const rawValue = attributes[axis.key as keyof PlaystyleAttributes];
            const val = rawValue ?? 0;
            const { x, y } = getCoordinates(i, val);
            const isHovered = hoveredAxis === axis.key;
            return (
              <g
                key={axis.key}
                className="cursor-pointer"
                onMouseEnter={() => setHoveredAxis(axis.key)}
                onMouseLeave={() => setHoveredAxis(null)}
              >
                <circle
                  cx={x}
                  cy={y}
                  r={isHovered ? "6" : "4.5"}
                  fill="var(--neu-surface)"
                  stroke={axis.color}
                  strokeWidth="2.5"
                  className="transition-all duration-200 shadow-sm"
                />
              </g>
            );
          })}

          {/* Axis Labels Around Perimeter */}
          {AXIS_CONFIG.map((axis, i) => {
            const { x, y } = getCoordinates(i, 122);
            const rawValue = attributes[axis.key as keyof PlaystyleAttributes];
            const val = rawValue ?? 0;
            const isHovered = hoveredAxis === axis.key;
            return (
              <g
                key={axis.key}
                transform={`translate(${x}, ${y})`}
                className="cursor-pointer transition-transform"
                onMouseEnter={() => setHoveredAxis(axis.key)}
                onMouseLeave={() => setHoveredAxis(null)}
              >
                <text
                  textAnchor="middle"
                  dominantBaseline="central"
                  className={`text-[10px] font-mono font-bold transition-colors ${
                    isHovered ? "fill-amber-500" : "fill-text-secondary"
                  }`}
                >
                  {axis.short} {rawValue == null ? "—" : val}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* ── Description & Integrated Micro-Metrics ── */}
      <div className="mt-3.5 pt-3.5 border-t border-[var(--neu-rim-dark)]/25">
        <p className="text-xs text-text-muted leading-relaxed font-sans">
          {description}
        </p>

        {/* 6 Tactical Dimensions with Vibrant Progress Bars */}
        <div className="mt-3 rounded-2xl border border-[var(--neu-rim)] bg-[var(--neu-surface-raised)]/60 p-2.5 grid grid-cols-3 gap-2">
          {AXIS_CONFIG.map((axis) => {
            const rawValue = attributes[axis.key as keyof PlaystyleAttributes];
            const val = rawValue ?? 0;
            const Icon = axis.icon;
            const isHovered = hoveredAxis === axis.key;
            return (
              <div
                key={axis.key}
                onMouseEnter={() => setHoveredAxis(axis.key)}
                onMouseLeave={() => setHoveredAxis(null)}
                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                  isHovered ? "bg-[var(--neu-surface)] shadow-xs border border-[var(--neu-rim)]" : "hover:bg-[var(--neu-surface)]/50"
                }`}
              >
                <div className="flex items-center justify-between text-[10px] font-mono mb-1">
                  <span className="flex items-center gap-1 text-text-muted">
                    <Icon className="h-3 w-3 shrink-0" style={{ color: axis.color }} />
                    <span className="font-semibold">{axis.short}</span>
                  </span>
                  <span className="font-bold text-text-primary">{rawValue == null ? "—" : val}</span>
                </div>
                <div className="h-1.5 w-full bg-[var(--neu-surface)] border border-[var(--neu-rim)] rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{ width: `${val}%`, backgroundColor: axis.color }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
