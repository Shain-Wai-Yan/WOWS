"use client";

import React, { useState } from "react";
import { Crosshair, Shield, Flame, Activity, Zap, Layers, Sparkles } from "lucide-react";
import type { PlaystyleAttributes } from "@/lib/paper-trading/types";

interface TraderPlaystyleRadarProps {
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

export default function TraderPlaystyleRadar({
  attributes,
  title,
  description,
}: TraderPlaystyleRadarProps) {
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
    <div className="rounded-3xl border border-hairline/80 bg-surface-1/75 dark:bg-surface-1/90 backdrop-blur-xl p-4 sm:p-5 shadow-xs flex flex-col justify-between h-full">
      {/* Header */}
      <div className="border-b border-hairline/70 pb-3 mb-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] sm:text-[11px] font-mono uppercase tracking-wider text-zinc-500 dark:text-zinc-400 font-medium">
            Tactical Execution Matrix
          </span>
          <span className="px-2.5 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/25 text-amber-600 dark:text-amber-400 text-[10px] font-mono font-semibold shrink-0">
            6-AXIS RADAR
          </span>
        </div>
        <h3 className="text-sm sm:text-base font-bold text-foreground flex items-center gap-1.5 mt-1 min-w-0">
          <Sparkles className="h-4 w-4 text-amber-500 shrink-0" />
          <span className="truncate">{title}</span>
        </h3>
      </div>

      {/* Radar SVG Display */}
      <div className="relative flex items-center justify-center py-1 max-w-full overflow-hidden">
        <svg
          viewBox={`0 0 ${size} ${size}`}
          width={size}
          height={size}
          className="overflow-visible select-none max-w-full h-auto max-h-[250px] sm:max-h-[280px]"
          aria-label="Playstyle Radar Chart"
        >
          <defs>
            {/* Holographic Glowing Polygon Gradient (Calibrated for Light & Dark) */}
            <linearGradient id="radarGradient" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.38" />
              <stop offset="50%" stopColor="#06b6d4" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#10b981" stopOpacity="0.38" />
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
                strokeWidth={isOuter ? "1.5" : "1.2"}
                className={isOuter ? "text-zinc-400 dark:text-white/60" : "text-zinc-400/80 dark:text-white"}
                strokeDasharray={isOuter ? undefined : "3 3.5"}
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
                strokeWidth="1.2"
                className="text-zinc-300 dark:text-white/40"
              />
            );
          })}

          {/* Glowing Stat Polygon Area */}
          <polygon
            points={statPoints}
            fill="url(#radarGradient)"
            stroke="#f59e0b"
            strokeWidth="2"
            className="transition-all duration-700 ease-out drop-shadow-[0_0_8px_rgba(245,158,11,0.25)]"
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
                  r={isHovered ? "5.5" : "4"}
                  style={{ fill: "var(--surface-1)" }}
                  stroke={axis.color}
                  strokeWidth="2.5"
                  className="transition-all duration-200 shadow-sm"
                />
              </g>
            );
          })}

          {/* Axis Labels Around Perimeter */}
          {AXIS_CONFIG.map((axis, i) => {
            const { x, y } = getCoordinates(i, 120);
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
                    isHovered ? "fill-amber-500 dark:fill-amber-400" : "fill-zinc-600 dark:fill-zinc-300"
                  }`}
                >
                  {axis.short} {rawValue == null ? "—" : val}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Description & Integrated Micro-Metrics */}
      <div className="mt-3 pt-3 border-t border-hairline/70">
        <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
          {description}
        </p>

        {/* Streamlined Micro-Stat Row (Adaptive Light & Dark) */}
        <div className="mt-3 rounded-2xl bg-surface-2/60 dark:bg-surface-2/40 border border-hairline/70 p-2.5 grid grid-cols-3 gap-2">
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
                  isHovered ? "bg-surface-3/80 dark:bg-surface-3" : "hover:bg-surface-3/40 dark:hover:bg-surface-3/50"
                }`}
              >
                <div className="flex items-center justify-between text-[10px] font-mono mb-1">
                  <span className="flex items-center gap-1 text-zinc-500 dark:text-zinc-400">
                    <Icon className="h-3 w-3 shrink-0" style={{ color: axis.color }} />
                    <span>{axis.short}</span>
                  </span>
                  <span className="font-bold text-foreground">{rawValue == null ? "—" : val}</span>
                </div>
                <div className="h-1 w-full bg-surface-3 dark:bg-surface-3/80 rounded-full overflow-hidden">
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
