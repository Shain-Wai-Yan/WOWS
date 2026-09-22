# WOWS Institutional Feature Program

This roadmap tracks the five-stage feature program approved for WOWS.

1. Trading and chart workflow: risk-based sizing and terminal shortcuts.
2. Performance and portfolio analytics: benchmark returns, correlations, and exposure breakdowns.
3. Persistent chart workspaces and corporate-event awareness.
4. Trade-journal coaching, preview-before-apply AI actions, and paper P&L cards.
5. Tracked-symbol screening, market context, and read-only paper-trade chart levels.

Implementation uses documented TradingView Advanced Charts v32.2 APIs and the existing market-data providers. Native Trading Platform-only features, automatic AI trading, broad-market ingestion, and unverified paid feeds remain outside the program.

Each stage is released only after its financial calculations, provider failure paths, responsive layouts, and production build have passed validation.

## Implementation status

- Stage 1 implemented in part: risk-dollar/equity sizing with server validation and fill metadata, plus guarded workstation shortcuts. Comparison, screenshot, timezone, and paper-level chart controls were removed after product review.
- Stage 2 implemented: benchmark-relative equity, pairwise correlation views, absolute-exposure allocation, and industry classifications with isolated provider failures.
- Stage 3 implemented: versioned owner-scoped workspaces with optimistic revisions and autosave; cached earnings events, badges, and TradingView timescale marks.
- Stage 4 implemented in part: closed-position episodes, persisted AI coaching reviews, and labelled paper P&L cards. The phrase-matching mutation prototype was removed; real model tool calls still need a typed proposal protocol before preview/apply actions can ship.
- Stage 5 implemented in part: tracked/curated symbol screener with saved presets, completed-bar technicals, real candle/volume chart panels, a weighted performance heatmap, futures-aware metadata, and market context. Its fast quote stage batches eligible US equities through Alpaca snapshots and uses Yahoo for Alpaca misses, futures, international listings, and crypto. Completed daily candles are read for all pre-warmed symbols through one Turso query; only cache misses reach the existing history provider waterfall. History and fundamentals enrich the table progressively. Paper-trade chart levels were removed after product review.

Dividend and split event markers remain dormant until verified provider entitlement is available, as specified by the plan. FX attribution on legacy journal episodes is reported as unavailable because old fills do not store the constant-FX counterfactual required for an accurate split.
