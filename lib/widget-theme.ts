/**
 * Theme translation for embedded TradingView widgets.
 *
 * The widget configs in `lib/constants.ts` are static objects written for a
 * dark-only app: `colorTheme: "dark"`, opaque `backgroundColor: "#141414"`, and
 * scale/plot colours picked against a near-black surface. Rather than duplicate
 * twenty configs per theme, `themeWidgetConfig` rewrites the theme-dependent
 * keys on the way through — see `components/TradingViewWidget.tsx`, which every
 * embedded widget in the app renders through.
 *
 * Keys are rewritten only when already present, except for `colorTheme`, so a
 * config that deliberately omits a key keeps TradingView's own default.
 */

export type ResolvedTheme = "light" | "dark"

/** Surfaces and text, kept in sync with the primitives in `app/globals.css`. */
const PALETTE = {
  dark: {
    /** --surface-1: the panel colour widgets sit on. */
    background: "#111318",
    /** --line */
    grid: "#262A32",
    /** --text-tertiary: axis and scale labels. */
    scaleText: "#7C8492",
    /** --accent-teal */
    plotLine: "#0FEDBE",
    upColor: "#34D399",
    downColor: "#FB7185",
  },
  light: {
    background: "#FFFFFF",
    grid: "#E1E6EF",
    scaleText: "#69727F",
    plotLine: "#089981",
    upColor: "#089981",
    downColor: "#F23645",
  },
} satisfies Record<ResolvedTheme, Record<string, string>>

/**
 * Embed widgets accept `colorTheme`; the advanced chart and the charting
 * library accept `theme`. Several configs set both, so both are handled.
 */
const THEME_KEYS = ["colorTheme", "theme"] as const

/**
 * Keys whose value is a surface colour. Rewritten only if the config already
 * sets one — `isTransparent: true` configs have no background and must keep
 * showing our own panel through the frame.
 */
const BACKGROUND_KEYS = ["backgroundColor", "toolbar_bg"] as const

const GRID_KEYS = ["gridColor", "gridLineColor"] as const

export function themeWidgetConfig<T extends Record<string, unknown>>(
  config: T,
  theme: ResolvedTheme
): T {
  const p = PALETTE[theme]
  const next: Record<string, unknown> = { ...config }

  // `colorTheme` is set unconditionally: it is the one key that decides whether
  // the widget paints its own chrome light or dark, and a missing value means
  // TradingView falls back to light regardless of our surface.
  next.colorTheme = theme
  for (const key of THEME_KEYS) {
    if (key in config) next[key] = theme
  }

  for (const key of BACKGROUND_KEYS) {
    if (key in config) next[key] = p.background
  }

  for (const key of GRID_KEYS) {
    // Several configs set the grid to the background colour to hide it, and one
    // uses a fully transparent rgba. Preserve a deliberately invisible grid
    // rather than making lines appear in one theme only.
    const current = config[key]
    if (typeof current === "string" && isInvisibleGrid(current, config)) continue
    if (key in config) next[key] = p.grid
  }

  if ("scaleFontColor" in config) next.scaleFontColor = p.scaleText
  if ("lineColor" in config) next.lineColor = p.plotLine
  if ("plotLineColorGrowing" in config) next.plotLineColorGrowing = p.plotLine
  if ("plotLineColorFalling" in config) next.plotLineColorFalling = p.plotLine

  // Charting-library configs carry colours inside `overrides`. Themed values go
  // LAST so they replace any surface/grid/scale colour the caller hardcoded,
  // while non-colour overrides (`mainSeriesProperties.style`, priceSource, …)
  // pass through untouched.
  if (config.overrides && typeof config.overrides === "object") {
    next.overrides = {
      ...(config.overrides as Record<string, unknown>),
      ...chartingLibraryOverrides(theme),
    }
  }

  return next as T
}

/** True when the grid was configured to be unseen (transparent, or equal to the background). */
function isInvisibleGrid(value: string, config: Record<string, unknown>): boolean {
  if (/rgba\([^)]*,\s*0\s*\)$/.test(value.replace(/\s/g, ""))) return true
  const bg = config.backgroundColor
  return typeof bg === "string" && bg.toLowerCase() === value.toLowerCase()
}

/** Overrides for the self-hosted charting library, which is configured via `overrides`. */
export function chartingLibraryOverrides(theme: ResolvedTheme) {
  const p = PALETTE[theme]
  return {
    "paneProperties.background": p.background,
    "paneProperties.backgroundType": "solid",
    "paneProperties.vertGridProperties.color": p.grid,
    "paneProperties.horzGridProperties.color": p.grid,
    "scalesProperties.textColor": p.scaleText,
    "scalesProperties.lineColor": p.grid,
    "mainSeriesProperties.candleStyle.upColor": p.upColor,
    "mainSeriesProperties.candleStyle.downColor": p.downColor,
    "mainSeriesProperties.candleStyle.borderUpColor": p.upColor,
    "mainSeriesProperties.candleStyle.borderDownColor": p.downColor,
    "mainSeriesProperties.candleStyle.wickUpColor": p.upColor,
    "mainSeriesProperties.candleStyle.wickDownColor": p.downColor,
    "mainSeriesProperties.hollowCandleStyle.upColor": p.upColor,
    "mainSeriesProperties.hollowCandleStyle.downColor": p.downColor,
    "mainSeriesProperties.hollowCandleStyle.borderUpColor": p.upColor,
    "mainSeriesProperties.hollowCandleStyle.borderDownColor": p.downColor,
    "mainSeriesProperties.hollowCandleStyle.wickUpColor": p.upColor,
    "mainSeriesProperties.hollowCandleStyle.wickDownColor": p.downColor,
    "mainSeriesProperties.haStyle.upColor": p.upColor,
    "mainSeriesProperties.haStyle.downColor": p.downColor,
    "mainSeriesProperties.haStyle.borderUpColor": p.upColor,
    "mainSeriesProperties.haStyle.borderDownColor": p.downColor,
    "mainSeriesProperties.haStyle.wickUpColor": p.upColor,
    "mainSeriesProperties.haStyle.wickDownColor": p.downColor,
    "mainSeriesProperties.barStyle.upColor": p.upColor,
    "mainSeriesProperties.barStyle.downColor": p.downColor,
    "mainSeriesProperties.columnStyle.upColor": p.upColor,
    "mainSeriesProperties.columnStyle.downColor": p.downColor,
  }
}

export function widgetSurface(theme: ResolvedTheme): string {
  return PALETTE[theme].background
}

/**
 * Concrete colours for the recharts panels (equity curve, allocation donut).
 *
 * recharts takes colours as props and writes them straight onto SVG attributes,
 * so unlike the rest of the app these cannot be left to CSS — they have to be
 * resolved in JS. Values mirror the primitives in `app/globals.css`.
 */
export function chartPalette(theme: ResolvedTheme) {
  return theme === "light"
    ? {
        axisText: "#69727F",
        refLine: "#C8D0DE",
        tooltipBg: "#FFFFFF",
        tooltipBorder: "#E1E6EF",
        tooltipLabel: "#5A6472",
        tooltipItem: "#0D1117",
        up: "#089981",
        down: "#F23645",
        cash: "#94A3B8",
        // Deepened from the dark-theme series: pale mid-tones like #eab308 and
        // #84cc16 are washed out against a white card.
        series: [
          "#D97706", "#2563EB", "#059669", "#9333EA", "#DB2777",
          "#0891B2", "#DC2626", "#65A30D", "#CA8A04",
        ],
      }
    : {
        axisText: "#7C8492",
        refLine: "#333842",
        tooltipBg: "#191C22",
        tooltipBorder: "#333842",
        tooltipLabel: "#A6ADB9",
        tooltipItem: "#F2F4F7",
        up: "#34D399",
        down: "#FB7185",
        cash: "#52525B",
        series: [
          "#F59E0B", "#3B82F6", "#10B981", "#A855F7", "#EC4899",
          "#06B6D4", "#EF4444", "#84CC16", "#EAB308",
        ],
      }
}
