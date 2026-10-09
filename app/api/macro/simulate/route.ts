import { NextRequest, NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/better-auth/session";
import { isAiRateLimited } from "@/lib/redis/rate-limit";
import { getWorldEconomyDashboardData } from "@/lib/macro/service";
import { getMyWatchlistSymbols } from "@/lib/actions/watchlist.actions";
import {
  calculateScenarioTelemetry,
  type ScenarioLabTelemetry,
} from "@/lib/macro/scenario-engine";
import { getExchangeRateQuote } from "@/lib/paper-trading/fx";

export const dynamic = "force-dynamic";

export interface MacroScenarioLabResult {
  telemetry: ScenarioLabTelemetry;
  aiBrief: {
    executiveThesis: string;
    scenarioBranching: {
      disinflationaryEasing: {
        regime: string;
        mechanism: string;
        equityImplication: string;
      };
      recessionaryEasing: {
        regime: string;
        mechanism: string;
        equityImplication: string;
      };
      dominantRegimeAssessment: string;
    };
    keyRisksAndCaveats: string[];
    transmissionInterpretation: string;
    catalystSignificance: string;
    model: string;
    latencyMs?: number;
  };
  timestamp: string;
}

// In-memory simulation cache (10 min TTL)
const cache = new Map<string, { data: MacroScenarioLabResult; expires: number }>();

function getCached(key: string): MacroScenarioLabResult | null {
  const item = cache.get(key);
  if (!item) return null;
  if (Date.now() > item.expires) {
    cache.delete(key);
    return null;
  }
  return item.data;
}

function setCached(key: string, data: MacroScenarioLabResult): void {
  if (cache.size > 100) {
    const firstKey = cache.keys().next().value;
    if (firstKey) cache.delete(firstKey);
  }
  cache.set(key, { data, expires: Date.now() + 10 * 60 * 1000 });
}

export async function POST(req: NextRequest) {
  // 1. Session Authentication Gate — strict login required
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json(
      {
        error: "Sign in required to access Macro Scenario Lab.",
        code: "UNAUTHENTICATED",
      },
      { status: 401 }
    );
  }

  // 2. Rate Limiting Gate
  if (await isAiRateLimited(userId)) {
    return NextResponse.json(
      {
        error: "You are running scenario simulations too quickly. Please pause a moment before requesting another scenario.",
        code: "RATE_LIMITED",
      },
      { status: 429 }
    );
  }

  try {
    const body = await req.json().catch(() => null);
    const query = typeof body?.query === "string" ? body.query.trim() : "";
    const scenarioId = typeof body?.scenarioId === "string" ? body.scenarioId.trim() : "";

    // Determine target scenario identifier
    let matchedScenarioId = "usdjpy_divergence";
    const qLower = query.toLowerCase();

    if (scenarioId) {
      matchedScenarioId = scenarioId;
    } else if (qLower.includes("oil") || qLower.includes("crude") || qLower.includes("brent") || qLower.includes("hormuz") || qLower.includes("red sea")) {
      matchedScenarioId = "oil_supply_shock";
    } else if (qLower.includes("10y") || qLower.includes("yield") || qLower.includes("treasury") || qLower.includes("term premium")) {
      matchedScenarioId = "us10y_surge";
    } else if (qLower.includes("china") || qLower.includes("pboc") || qLower.includes("yuan") || qLower.includes("reflation")) {
      matchedScenarioId = "china_stimulus";
    }

    const cacheKey = `${userId}:${matchedScenarioId}:${query.slice(0, 80)}`;
    const cached = getCached(cacheKey);
    if (cached) {
      return NextResponse.json({ ...cached, cached: true });
    }

    // 3. Load Real WOWS Macro Telemetry, Live FX, & User Watchlist Symbols
    const [macroData, userWatchlistSymbols, usdJpyQuoteRes] = await Promise.all([
      getWorldEconomyDashboardData(),
      getMyWatchlistSymbols(),
      getExchangeRateQuote("USD", "JPY").catch(() => null),
    ]);

    const usdJpyRateData = usdJpyQuoteRes && usdJpyQuoteRes.rate > 0
      ? {
          rate: usdJpyQuoteRes.rate,
          source: usdJpyQuoteRes.isFallback
            ? "Institutional Baseline (Fail-Open)"
            : `Market Quote (${usdJpyQuoteRes.source})`,
          asOf: new Date().toISOString(),
          isFallback: usdJpyQuoteRes.isFallback,
        }
      : {
          rate: 151.80,
          source: "Institutional Benchmark Baseline",
          asOf: new Date().toISOString(),
          isFallback: true,
        };

    // 4. Deterministic Quantitative Calculation from Live WOWS State
    const telemetry = calculateScenarioTelemetry({
      scenarioId: matchedScenarioId,
      customQuery: query,
      centralBanks: macroData.centralBanks,
      differentials: macroData.differentials,
      sovereignBonds: macroData.sovereignBonds,
      commodityFlows: macroData.commodityFlows,
      calendar: macroData.calendar,
      userWatchlistSymbols,
      fxRates: {
        USDJPY: usdJpyRateData,
      },
    });

    // 5. Build Grounded Prompt for Gemini Reasoning Layer
    const apiKey =
      process.env.GEMINI_API_KEY ||
      (process.env.GOOGLE_API_KEYS
        ? process.env.GOOGLE_API_KEYS.split(",")[0]?.trim()
        : null) ||
      process.env.GOOGLE_GENERATIVE_AI_API_KEY;

    if (!apiKey) {
      return NextResponse.json(
        { error: "AI reasoning engine key is not configured." },
        { status: 503 }
      );
    }

    const systemPrompt = `You are the Chief Quantitative Macro Strategist at WOWS Terminal.
WOWS has already calculated the exact baseline state, mathematical shock deltas, historical analogs, and portfolio sensitivities.
Your role is NOT to fabricate numbers or invent trading recommendations.
Your role is the institutional reasoning and interpretation layer:
1. Scenario Branching (MANDATORY): For any scenario involving Federal Reserve rate adjustments, explicitly analyze:
   - DISINFLATIONARY EASING (Soft landing): Lower yields reduce equity discount hurdles without impairing cash flows, boosting duration multiples (ADBE, CRM, ORCL).
   - RECESSIONARY EASING (Hard landing): Lower yields occur in response to deteriorating labor conditions and revenues; downward earnings revisions overwhelm multiple relief.
2. Risk-Asset Transmission: Crypto (BTC) transmission is CONDITIONAL on cross-border carry liquidation and systemic margin calls, not a guaranteed mechanical certainty.
3. Distinguish statutory central bank policy changes from market-priced expectations in historical analogs.
4. Explain why the calculated delta and spread shift matter for cross-border capital repatriation.

Return STRICTLY valid JSON with no markdown formatting:
{
  "executiveThesis": "Deep 2-3 sentence institutional synthesis of the calculated shock.",
  "scenarioBranching": {
    "disinflationaryEasing": {
      "regime": "Disinflationary Easing / Non-Recessionary",
      "mechanism": "Lower Treasury discount hurdles expand equity valuation multiples without cash flow impairment.",
      "equityImplication": "Growth equities and cloud SaaS (ADBE, CRM, ORCL) benefit from multiple expansion."
    },
    "recessionaryEasing": {
      "regime": "Recessionary Easing / Hard Landing",
      "mechanism": "Yield declines reflect deteriorating corporate revenue trajectory and labor market slack.",
      "equityImplication": "Earnings downgrades overwhelm discount rate support, leading to cyclical de-rating."
    },
    "dominantRegimeAssessment": "Assessment of which regime currently predominates based on macro telemetry."
  },
  "transmissionInterpretation": "Explanation of how the monetary and FX shift propagates into cash flows.",
  "keyRisksAndCaveats": [
    "Institutional risk caveat 1 (e.g. conditionality on labor market vs growth data)",
    "Institutional risk caveat 2",
    "Institutional risk caveat 3"
  ],
  "catalystSignificance": "Why the upcoming scheduled economic calendar releases serve as the decisive test for this scenario."
}`;

    const contextPayload = {
      scenario: telemetry.title,
      trigger: telemetry.triggerStatement,
      scenarioValidation: telemetry.scenarioValidation,
      canonicalUsdJpy: telemetry.provenance.canonicalUsdJpy,
      currentState: telemetry.currentState,
      calculatedDeltas: telemetry.calculatedShocks,
      historicalAnalogsMedian: telemetry.historicalAnalogs.observedMedianOutcome,
      historicalAnalogsRange: telemetry.historicalAnalogs.observedRange,
      watchlistEvaluated: telemetry.instrumentSensitivities.map((s) => ({
        symbol: s.symbol,
        exposure: s.exposureChannel,
        sensitivity: s.direction,
        score: s.sensitivityDisplay,
        confidence: s.confidence,
      })),
      nextCalendarEvents: telemetry.scheduledCatalysts.map((c) => ({
        event: c.event,
        country: c.country,
        date: c.date,
        consensus: c.consensus,
        previous: c.previous,
        source: c.source,
      })),
    };

    const modelsToTry = ["gemini-2.5-flash-lite", "gemini-2.5-flash"];
    let rawText = "";
    let usedModel = modelsToTry[0];
    const aiStartTime = Date.now();

    for (const model of modelsToTry) {
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
        const res = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [
              {
                role: "user",
                parts: [
                  {
                    text: `${systemPrompt}\n\nWOWS DETERMINISTIC MACRO TELEMETRY DATA:\n${JSON.stringify(contextPayload, null, 2)}`,
                  },
                ],
              },
            ],
            generationConfig: {
              responseMimeType: "application/json",
              temperature: 0.2,
            },
          }),
          signal: AbortSignal.timeout(12000),
        });

        if (res.ok) {
          const json = await res.json();
          const candidateText = json.candidates?.[0]?.content?.parts?.[0]?.text;
          if (candidateText) {
            rawText = candidateText;
            usedModel = model;
            break;
          }
        }
      } catch (err) {
        console.warn(`[MacroScenarioLab] AI error with model ${model}:`, err);
      }
    }

    let parsedAi = {
      executiveThesis: "Calculated policy spread compression shifts carry economics, favoring domestic lenders while creating currency translation friction for unhedged export earners.",
      scenarioBranching: {
        disinflationaryEasing: {
          regime: "Disinflationary Easing / Non-Recessionary",
          mechanism: "Lower Treasury discount hurdles expand equity valuation multiples without corporate revenue impairment.",
          equityImplication: "Enterprise software (ADBE, CRM, ORCL) and long-duration tech benefit from valuation multiple expansion.",
        },
        recessionaryEasing: {
          regime: "Recessionary Easing / Hard Landing",
          mechanism: "Lower yields reflect macro deterioration; downward earnings revisions overwhelm discount rate relief.",
          equityImplication: "Broad market equities face earnings de-rating; defensive cash proxies outperform.",
        },
        dominantRegimeAssessment: "Labor and inflation indicators suggest an orderly normalization cycle, favoring disinflationary duration support over hard landing contraction.",
      },
      transmissionInterpretation: "The mathematical rate differential change directly alters forward currency hedging costs and marginal cross-border fixed income allocations.",
      keyRisksAndCaveats: [
        "Easing impact is highly conditional on whether rate reductions reflect orderly disinflation or economic deceleration.",
        "Unhedged institutional cross-border capital repatriation may produce short-term liquidity dislocations.",
        "Currency volatility may trigger non-linear stop-out thresholds in leveraged carry positions.",
      ],
      catalystSignificance: "Upcoming central bank statements and inflation prints will determine whether rate expectations re-anchor or widen further.",
    };

    if (rawText) {
      try {
        const p = JSON.parse(rawText);
        if (p.executiveThesis) {
          parsedAi = {
            executiveThesis: p.executiveThesis,
            scenarioBranching: p.scenarioBranching || parsedAi.scenarioBranching,
            transmissionInterpretation: p.transmissionInterpretation || parsedAi.transmissionInterpretation,
            keyRisksAndCaveats: Array.isArray(p.keyRisksAndCaveats) && p.keyRisksAndCaveats.length > 0
              ? p.keyRisksAndCaveats
              : parsedAi.keyRisksAndCaveats,
            catalystSignificance: p.catalystSignificance || parsedAi.catalystSignificance,
          };
        }
      } catch (parseErr) {
        console.warn("[MacroScenarioLab] AI JSON parse fallback:", parseErr);
      }
    }

    const result: MacroScenarioLabResult = {
      telemetry,
      aiBrief: {
        ...parsedAi,
        model: usedModel,
        latencyMs: Date.now() - aiStartTime,
      },
      timestamp: new Date().toISOString(),
    };

    setCached(cacheKey, result);
    return NextResponse.json(result);
  } catch (error) {
    console.error("[MacroScenarioLab] Error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to evaluate macro scenario",
      },
      { status: 500 }
    );
  }
}
