# WOWS — Business Plan Workbook

**Product:** WOWS (Wolf of Wall Street) — an AI-enhanced stock-market analysis & risk-free trading-practice platform
**Maker:** Shain Studio (solo founder build)
**Purpose of this file:** Raw, detailed building blocks for you to assemble your own competition business plan. This is **not** the finished plan — it is the scaffolding, the facts, the frameworks, and the drafted lines you edit into your own voice.

---

## 0. How to use this workbook

Read the legend, then work top to bottom. Every section is a plan component. Fill the brackets, cut what you don't need, keep the tables.

| Marker | Meaning |
|---|---|
| `[FILL: …]` | **You must insert this** — a number, name, or local fact only you can supply/source. |
| `[ILLUSTRATIVE]` | Example numbers I invented to show the *shape* of the math. **Replace before presenting** — do not quote these to judges as real. |
| 💬 *Commentary* | My advice on how to play it / what judges will poke at. |
| ✅ **FACT (audited)** | Verified true from your actual codebase — safe to state with confidence. |

**Ground rule for winning against 70 teams:** most teams will pitch an *idea*. You pitch a *working product* with a licensed professional charting engine and a real trading engine. Lead with that everywhere. Your credibility is your unfair advantage — don't bury it.

**Positioning locked for this workbook (your choices):**
- Market: **emerging market / your region** (illustrated with Myanmar / Southeast Asia — swap if your region differs → `[FILL: country/region]`).
- Revenue lead: **Freemium B2C subscriptions** (secondary streams listed).
- Tone: **competition-first but honest** — persuasive story, no fabricated numbers.

---

## 1. Fact sheet — what is actually built (your credibility spine)

💬 *Put a condensed version of this on a "Product Status" slide. It's the thing 65 of 70 teams cannot show.*

✅ **FACT (audited):**
- **~17,500 lines** of production TypeScript/React across a full-stack Next.js 16 app.
- **97 commits** over ~10 months (Aug 2025 → Jun 2026), sustained solo development.
- **Type-checked strict build passes** (`ignoreBuildErrors: false`) and lints clean — i.e. engineered, not a prototype held together with tape.
- **Officially licensed, self-hosted TradingView Advanced Charts** engine (`charting_library.standalone.js`) served from your own subdomain, fed by a **complete custom UDF datafeed backend** you built (`/api/tradingview/config, symbols, history, search, quote, time`). This is the *approved, application-gated* professional charting library — the same class of engine used across major financial websites — **not** the free public embed widget anyone can copy-paste.
- Live market data via **Finnhub**; independent live pricing path (Yahoo v8) powering the trading engine.
- **Multi-model AI** with automatic failover (**Gemini** primary → **Groq / gpt-oss-120b** fallback), streaming responses — resilient to any single provider's outage or rate limit.
- Auth & accounts via **Better Auth**; data in **MongoDB**; durable lifecycle/cache jobs via **Inngest**; high-frequency paper trading and alerts via a standalone worker; transactional/lifecycle email via **Resend**.

**Maturity level (state this honestly — judges respect it):**
> "WOWS is **build-complete and pre-launch**: a production-grade platform with all seven core modules working end-to-end, deliberately built in stealth as a solo project and **never publicly launched, advertised, or opened to users**. It is **pre-revenue, pre-user, pre-scale** — what's de-risked is *execution* (the product exists and works); what's ahead is *commercialization and go-to-market* (launch, billing, real-time-data tier, test suite, load-hardening), not core invention."

💬 *This is the honest and — played right — winning frame: you retired the single hardest startup risk (can it actually be built, and does it work?) before spending a cent. Do not fake traction you don't have; zero users is completely fine when the product is real and launching is the plan. See §14 for how to defend this.*

---

## 2. The problem

💬 *Frame the problem in YOUR region. This is where the emerging-market angle wins — the pain is sharper and less served than in the US.*

**Draft narrative (edit with local specifics):**

> In `[FILL: your region]`, a fast-growing population of young, phone-first adults wants to build wealth and understand markets — but the on-ramp is broken:
> 1. **Learning is theoretical and scary.** People are told "invest" but have no safe place to practice. Their first mistakes happen with real money they can't afford to lose.
> 2. **The good tools aren't built for them.** World-class platforms are English-only, assume a US/EU bank and brokerage, are price-gated in USD, or are outright inaccessible/blocked locally.
> 3. **"Analysis" means drowning in raw data.** Existing apps show the *what* (prices, charts) but not the *why* or *what next*. A beginner can't turn a candlestick chart into a decision.
> 4. **Trust is low and scams are high.** Without a credible, educational, no-real-money environment, newcomers fall for "guaranteed returns" schemes.

**The one-sentence problem:**
> "`[FILL: region]`'s next generation of investors has the ambition and the smartphone — but no safe, localized, intelligent place to *learn how markets actually work before risking real money*."

💬 *Bring one real anecdote or a small local stat here (a survey of classmates, a news headline about rising retail interest, a local financial-literacy gap report). One credible local data point beats ten global ones. See §21 sourcing checklist.*

---

## 3. The solution — what WOWS is

**One-liner (elevator):**
> "WOWS is a flight-simulator for investing: a risk-free, AI-guided trading platform where anyone learns to analyze and trade real markets with virtual money — before risking a cent."

**Longer version:**
> WOWS combines three things people normally need three separate tools for: (1) **professional-grade market analysis** (licensed TradingView Advanced Charts + live data + curated news), (2) an **AI Analyst** that reads your actual watchlist and the day's news and explains markets in plain language, and (3) a **realistic paper-trading brokerage** where you practice real order types, manage risk, and see your performance — all in one clean, fast, mobile-first "command center."

💬 *The strategic insight to say out loud: the market has "learn" tools (Investopedia articles) and "do" tools (broker apps) as separate worlds. WOWS collapses learn-and-do into one loop — read → ask AI → practice → see result → improve. That loop is the product.*

---

## 4. Core features → business value (the "feature-as-a-business" map)

💬 *You explicitly asked for this. This table is gold in a business plan because it translates every engineering feature into a monetizable/strategic reason-to-exist. Use it as an appendix AND mine it for slide bullets.*

| # | Core feature (✅ built) | What it does | Business value / how it becomes revenue or moat |
|---|---|---|---|
| 1 | **Paper-Trading Brokerage** | $100k virtual account, real live prices, market/limit/stop orders, long & short, Reg-T margin (50%/25%), auto margin-call liquidation, fractional shares, $1 commission + 5bps slippage simulation, cancel/reset. | **The core habit loop & retention engine.** Free to start (acquisition), realism gated behind Pro (bigger accounts, more positions). Powers sponsored competitions. Zero regulatory burden — no real money. |
| 2 | **AI Analyst (context-aware)** | Chat that injects the user's *own* watchlist + live news into the model, streams answers, auto-fails-over Gemini→Groq. | **The premium hook & the differentiator.** Free users get limited queries; unlimited/deeper analysis is the #1 upsell to Pro. Context-awareness is hard to copy and feels magical in a demo. |
| 3 | **Licensed TradingView Advanced Charts** | Self-hosted professional charting library on your subdomain w/ full custom UDF datafeed. | **Credibility + barrier to entry.** Signals "real company," not a student toy. Approval-gated license competitors can't just clone. Advanced drawing/indicators = a Pro-tier feature. |
| 4 | **Dynamic Watchlists** | Per-user, persistent, sortable, keyboard-navigable stock/crypto tracking. | **Engagement + data asset.** Number of watchlists is a natural free-vs-Pro limit. Watchlist data feeds the AI and future personalization/ads/lead-gen. |
| 5 | **Price Alerts** | Upper/lower & greater/less-than threshold alerts. | **Re-engagement lever** (pulls users back → retention). Alert *volume* and channels (email/push) are a clean Pro gate. |
| 6 | **News Feed** | Curated, per-symbol financial news aggregation. | **Daily-active driver** + fuel for the AI's context. Sponsorable; future licensed/premium sources = a tier. |
| 7 | **Alpha Dashboard** | Unified command center: watchlist, headlines, market pulse, quick trade. | **The retention surface & home base.** Where upsells, streaks, and competitions surface. |
| 8 | **Public Leaderboard** | Ranks all users by total return %. | **Growth + monetization multiplier.** Powers *sponsored trading competitions* (brokers/brands pay for prizes & lead-gen). Social proof + virality. |
| 9 | **Protected public onboarding** | Public signup with email verification, bot protection and rate limits. | **Low-friction acquisition with a controlled abuse and infrastructure-cost boundary.** |
| 10 | **Personalized onboarding** | Captures investment goals, risk tolerance, preferred industry, country. | **Segmentation + personalization data** from day one. Enables tailored AI, targeted upsells, and a real user-profile dataset (future value). |
| 11 | **Automated lifecycle email** | AI-personalized welcome email; daily AI news-summary email (cron). | **Retention & reactivation for near-zero cost.** The daily digest is a habit hook and a Pro upsell surface. |
| 12 | **Crypto module** | Crypto dashboard, BTC chart, crypto paper-trading. | **Audience expansion** — crypto pulls a younger, high-intent demographic into the same funnel. |

💬 *Notice: almost every feature has a "natural free-vs-paid line" (query limits, account size, # watchlists, alert count/channels). That's not an accident — it means your freemium tiering writes itself. Point that out to judges: "the product was architected with monetization seams already in place."*

---

## 5. Why now (market timing)

💬 *Judges want to know why this wins in `[FILL: year]` and not 5 years ago or 5 years from now. Pick 3-4 tailwinds and back each with a source (§21).*

- **Smartphone + mobile-internet penetration** in `[FILL: region]` crossed the threshold where a phone-first financial app is viable for the mass market. `[FILL: local stat]`
- **A rising, young middle class** with disposable income and rising interest in investing/side-income. `[FILL: local stat]`
- **AI just became cheap and good enough** to give every beginner a "personal analyst" — impossible/too expensive to offer at this quality even ~2 years ago.
- **Retail-investing culture is going global**, arriving in emerging markets after its US/India boom — WOWS meets it at the *learning* stage, before the brokers arrive.
- **Financial-literacy is a stated policy/education priority** in many emerging economies `[FILL: local program/policy if any]` — tailwind for the B2B2C (school) expansion.

---

## 6. Target customers & personas

**Primary segment (lead with this):** young, phone-first aspiring investors in `[FILL: region]`, roughly `[FILL: age range, e.g. 18–34]`, students and early-career, curious about markets, risk-averse about losing real money, English-comfortable-enough or served by `[FILL: localization plan]`.

**Persona A — "The Curious Student" (core freemium user)**
- Uni student / fresh grad, follows finance content on social media, wants to invest but has little capital and less confidence.
- **Job to be done:** "Let me learn how this actually works without losing money or looking stupid."
- **Hook:** free paper account + AI that answers "what does this chart mean?" in plain language.

**Persona B — "The Aspiring Trader" (core Pro converter)**
- Already dabbles, wants realistic practice (shorting, margin, limit orders), competitions, and deeper AI analysis.
- **Job to be done:** "Sharpen my edge and prove my returns before I put in real money."
- **Hook:** realistic engine + leaderboard + unlimited AI → converts to Pro.

**Persona C — "The Institution" (secondary, B2B2C — later)**
- A university finance program, a financial-literacy NGO, or a broker needing a safe onboarding sandbox.
- **Job to be done:** "Give my students/customers measurable, safe, hands-on practice."
- **Hook:** cohort codes + leaderboard-based assignments + per-seat licensing.

💬 *Keep B2C the star. Mention B2B2C as the "expansion path" so judges see a bigger TAM without diluting your focused story.*

---

## 7. Market sizing (TAM / SAM / SOM) — framework + illustrative example

💬 **Judges scrutinize this hard.** Do it bottom-up, cite every number (§21), and label assumptions. Below is the *method* + an `[ILLUSTRATIVE]` worked example. **Replace every number with sourced local figures.**

**Definitions to state:**
- **TAM** — everyone who could conceivably use it (total addressable).
- **SAM** — the slice you can serve now (your region, your language, your channel).
- **SOM** — what you can realistically capture in `[FILL: 3–5]` years.

**Worked example (ALL NUMBERS `[ILLUSTRATIVE]` — replace):**

| Layer | Definition | Example math `[ILLUSTRATIVE]` | Result |
|---|---|---|---|
| **TAM** | Adults with a smartphone in `[FILL: region]` interested in investing/finance | `[ILLUSTRATIVE]` 20,000,000 smartphone adults × 30% finance-interested | **6,000,000** |
| **SAM** | Of those, reachable now (right age, online, English/localized) | 6,000,000 × 40% | **2,400,000** |
| **SOM (yr 3)** | Realistic capture given GTM & budget | 2,400,000 × 5% adoption | **120,000 users** |
| **Paying (yr 3)** | SOM × freemium conversion | 120,000 × 5% conversion | **6,000 Pro subs** |
| **Revenue (yr 3)** | Paying × ARPU | 6,000 × `[FILL: local price]`/yr | **`[ILLUSTRATIVE]` $X ARR** |

💬 *The credible move: derive SOM **bottom-up from your funnel** (reach → signup → activation → paid), not top-down %. Judges trust "we can reach N students through M campus clubs at C cost" far more than "we'll take 5% of the market." Show BOTH — top-down for size, bottom-up for believability.*

**Sourcing note to say aloud:** "These are labeled assumptions; the model is what matters — change any input and the outputs update. Our sensitivity range is `[FILL: low/base/high]`."

---

## 8. Business model & revenue streams

**Primary: Freemium B2C subscription.** Free tier drives acquisition and habit; Pro (and later Premium) monetize depth, realism, and real-time data.

**Revenue streams, in priority order:**

1. **Pro / Premium subscriptions (PRIMARY).** Monthly & annual. Drivers below in §9.
2. **Sponsored trading competitions.** Brokers/brands/fintechs sponsor prize pools on your existing leaderboard; you charge sponsorship + deliver engaged, qualified leads. *(Your leaderboard already exists — near-zero build cost.)*
3. **Brokerage referral / affiliate ("graduation" revenue).** When a user is ready for real money, refer them to a regulated local/partner broker for a per-signup or rev-share bounty. Ethical framing: "we teach; when you're ready, we hand you to a licensed broker." `[FILL: name likely partner brokers]`
4. **B2B2C licensing (EXPANSION).** Per-seat/per-cohort licenses to universities, literacy NGOs, banks. Fewer, larger, stickier contracts.
5. **White-label / API (LATER).** License the simulator + AI as an onboarding sandbox to brokers/banks under their brand.
6. **Data & insights (LATER, privacy-safe & aggregate only).** Anonymized trends on what beginners trade/ask — valuable to partners. *Handle with explicit consent; don't overplay this to judges — it reads as creepy if mishandled.*

💬 *Say clearly: "Streams 1–3 need almost no new engineering — the leaderboard, accounts, and AI already exist. That's why we can monetize quickly."*

---

## 9. Pricing & tiers (concrete, editable)

💬 *Price in **local currency** at psychologically local price points — do NOT just convert US SaaS prices; that's the #1 emerging-market pricing mistake. Anchor to "a coffee a month," a data top-up, or a streaming subscription your users already buy.*

| | **Free** (acquisition) | **Pro** (`[FILL: local price]`/mo) | **Premium** (`[FILL: local price]`/mo) |
|---|---|---|---|
| Paper account size | $100k virtual | Larger / resettable | Multiple accounts |
| AI Analyst | `[FILL: N]` queries/day | Unlimited, deeper model | Unlimited + priority + advanced |
| Market data | Delayed / standard | Real-time `[FILL]` | Real-time + extended |
| Advanced Charts (indicators/drawings) | Basic | Full pro toolset | Full + saved layouts |
| Watchlists | `[FILL: e.g. 1–2]` | `[FILL: e.g. 10]` | Unlimited |
| Price alerts | `[FILL: few]`, email | More, multi-channel | Unlimited + push/SMS |
| Competitions | Join public | Join all + entry perks | Host private cohorts |
| News digest | Weekly | Daily AI digest | Daily + custom |
| Support | Community | Standard | Priority |

💬 *Keep the **free tier genuinely useful** — it's your top marketing channel in a low-trust market. The upgrade triggers should be the moments of maximum desire: "you hit your AI limit right when you needed one more answer," "you want to short but need Pro." Those seams already exist in your code (§4).*

**Annual discount:** offer `[FILL: ~2 months free]` on annual to boost cash + retention.

---

## 10. Unit economics (template + illustrative)

💬 *This is where "both tones" matters: keep it honest. Judges love a founder who knows their CAC:LTV.*

**Fill these from your own plan (`[ILLUSTRATIVE]` values shown):**

| Metric | Formula | `[ILLUSTRATIVE]` value | Your number |
|---|---|---|---|
| ARPU (paying) | monthly price | `[ILLUSTRATIVE]` $3/mo | `[FILL]` |
| Free→Pro conversion | paid ÷ active | `[ILLUSTRATIVE]` 4% | `[FILL]` |
| Gross margin | (rev − variable cost) ÷ rev | `[ILLUSTRATIVE]` 80% | `[FILL]` |
| Avg. subscriber lifetime | 1 ÷ monthly churn | `[ILLUSTRATIVE]` 12 mo | `[FILL]` |
| **LTV** | ARPU × lifetime × margin | `[ILLUSTRATIVE]` $3×12×0.8 = **$28.80** | `[FILL]` |
| **CAC** | spend ÷ new paid users | `[ILLUSTRATIVE]` $6 | `[FILL]` |
| **LTV:CAC** | LTV ÷ CAC | `[ILLUSTRATIVE]` **~4.8:1** | `[FILL]` |
| Payback period | CAC ÷ (ARPU×margin) | `[ILLUSTRATIVE]` ~2.5 mo | `[FILL]` |

**Variable cost per user to remember (your real cost drivers):** AI inference (mitigated — you fail over to cheaper Groq and cap free queries), market-data API, hosting/DB. 💬 *Your multi-model AI failover is a genuine cost story: "we're not locked to one AI vendor's pricing; we route to the cheapest viable model." Say it.*

---

## 11. Go-to-market (phased)

**Phase 0 — Silent build (DONE ✅).** Full product built solo in stealth with protected public signup ready for launch — no launch, no marketing, no users yet. *You are here: launch-ready and about to go to market — this competition can be the launch moment itself.*

**Phase 1 — Community-led launch in `[FILL: region]` (0–6 mo).**
- Campus ambassadors / finance & investing clubs (you're *in* a business university — that's channel #1, free).
- Local finance content creators / micro-influencers (paper-trading challenges are inherently shareable).
- The **leaderboard competition** as a launch campaign: a public "`[FILL: region]` Trading Challenge" with a small prize — viral, cheap, on-brand.
- A public beta waitlist and cohort-based launch messaging to create demand.

**Phase 2 — Freemium scale + first Pro revenue (6–18 mo).**
- Content/SEO + social loops (shareable AI insights, P&L cards, leaderboard rank cards).
- Referral mechanic (invite friends → perks).
- Turn on billing; optimize the free→Pro seams.
- First **sponsored competition** with a broker/fintech partner.

**Phase 3 — B2B2C + regional expansion (18 mo+).**
- License cohorts to universities / literacy NGOs.
- Localize to adjacent markets `[FILL: neighboring countries/languages]`.
- Broker affiliate "graduation" partnerships.

💬 *Your cheapest, highest-credibility first channel is literally the room you'll be pitching in: your own university. Say "our beachhead is students like the ones judging this — and we can prove product-market fit on this campus first."*

---

## 12. Competitive landscape & differentiation

💬 *Never say "we have no competition" — judges read that as "I didn't do my homework." You DO have competitors; your point is you win a specific wedge.*

| Competitor | What they are | Where they fall short for YOUR user | WOWS edge |
|---|---|---|---|
| **Investopedia Simulator** | Free US stock sim + articles | US-centric, dated UX, no real AI copilot, no crypto/short realism, not localized | Modern UX + context-aware AI + localized + licensed pro charts |
| **TradingView** | Best-in-class charts + social | Overwhelming for beginners, subscription in USD, analysis ≠ guided learning | We *use* the same charting engine but wrap it in guided, AI-explained learning + practice |
| **Webull / Thinkorswim paper trading** | Paper mode inside a US broker | Requires the broker's ecosystem, US market access, steep learning curve, no teaching AI | Standalone, beginner-first, no brokerage account or US bank needed |
| **Robinhood / local broker apps** | Real-money trading | Real money = real risk for beginners; no safe practice; not education | We're the *safe on-ramp before* them (and refer to them = partner, not enemy) |
| **Local/regional apps** `[FILL]` | `[FILL]` | `[FILL: usually no AI, no licensed pro charts, no realistic engine]` | Product depth + AI + licensed charting they can't match |

**Your one-line differentiation:**
> "Everyone else makes you choose between *learning about* markets and *practicing in* them, in tools built for someone else's country. WOWS is the only localized, AI-guided place where `[FILL: region]`'s beginners do both — on a professional, officially-licensed charting engine — with zero real-money risk."

---

## 13. Moat & defensibility (why you won't be trivially copied)

1. **Licensed, self-hosted TradingView Advanced Charts.** ✅ Application-gated professional license + a full custom UDF datafeed you engineered. A weekend-cloner cannot replicate this — it's a legal + technical barrier. **Headline this.**
2. **Context-aware AI (watchlist + news injected).** ✅ Not a generic chatbot bolted on — it reads the user's actual portfolio and the day's news. Data + integration depth compound over time.
3. **A genuinely realistic trading engine.** ✅ Margin, shorting, limit/stop, liquidation, P&L math — most "sims" are toys; yours is auditably correct (documented financial model).
4. **First-mover + local brand in `[FILL: region]`.** Trust and community are hard to copy in low-trust markets.
5. **Data flywheel.** Every session teaches the AI (via context) what beginners struggle with → better product → more users. `[FILL: describe your flywheel]`
6. **Cost resilience via multi-model AI.** ✅ Not hostage to one vendor's pricing.

💬 *Rank #1 and #2 as your true moats. #4–5 are "developing" moats — say so honestly.*

---

## 14. Traction & proof (state your level honestly)

💬 *You have **no market traction yet** — WOWS was a silent solo build, never launched or advertised, so there are no users, signups, or testimonials. **Do not invent any.** Judges smell fake traction instantly and it's the fastest way to lose credibility. Claim the traction you genuinely have instead: **execution traction** — you've *done* the thing the other 69 teams are only promising.*

✅ **FACT (audited) — what you can truthfully claim today:**
- A **build-complete, working product** across **all 7 core modules** — demonstrable live, right now, on a phone.
- ~**17,500 LOC**, **97 commits**, ~**10 months** sustained solo build — proof of execution, not just an idea.
- **Officially licensed** professional charting integrated and working.
- Clean strict-type build + lint — engineering discipline.

**Be upfront about what you DON'T have yet (and fold it into the plan):**
- No public launch, no marketing spend, **zero users so far — by design.** "We de-risked the build before the spend."
- **Demand is not yet validated** — honestly, this is your #1 open risk. Your immediate next step (and part of the ask) is a **validated launch on this campus** — the judges' own community becomes your first test market.

💬 *The line that wins this: "Most startups spend money to find out whether they can build the product. We already know we can — it works, and I'll show you. What we're here to do now is put it in front of real users, starting with this campus." That reframes zero-users from a hole into a disciplined sequence — build first, spend second.*

---

## 15. Roadmap (12–18 months)

| Horizon | Focus | Key items |
|---|---|---|
| **Now → 3 mo** | Commercialize | Billing/subscriptions, real-time-data Pro tier, free-tier limits, analytics instrumentation, `[FILL: localization pass]` |
| **3 → 6 mo** | Launch & grow | Campus/creator GTM, referral loop, first sponsored competition, mobile polish/PWA `[FILL: native app?]` |
| **6 → 12 mo** | Monetize & harden | Optimize conversion, add test suite (per your own tech doc), scale infra, second market `[FILL]` |
| **12 → 18 mo** | Expand model | B2B2C cohort licensing, broker affiliate partnerships, API/white-label pilot |

💬 *Pull the "known limitations" from your own `docs/PAPER_TRADING.md` (no test suite yet, cron-based fills, single-vendor data caveats) into honest roadmap items. Turning your own documented gaps into a credible roadmap shows maturity judges reward.*

---

## 16. Team

💬 *Solo-founder is fine — frame it as a strength (you built a licensed, working platform alone = exceptional execution) plus a clear hiring plan.*

- **`[FILL: Your name]` — Founder / Builder.** Designed and built the entire platform solo: full-stack engineering, the licensed charting integration, the trading engine, and the AI system. `[FILL: your relevant background / studies]`.
- **Advisors:** `[FILL: any professor, mentor, finance professional]`.
- **Planned early hires (post-funding/validation):** `[FILL: e.g. growth/community lead, a second engineer, local finance content person]`.

**Why this team wins:** "One founder shipped what most seed-funded teams need 3–5 people for. Give this execution engine fuel and a team, and it compounds."

---

## 17. Financial projections (3-year skeleton)

💬 *Keep it a **driver-based model**, not made-up hockey sticks. Every output = inputs you can defend. All values below `[ILLUSTRATIVE]`.*

**Drivers (fill these):** new users/mo, activation %, free→Pro %, ARPU, monthly churn, CAC, variable cost/user, fixed opex.

| | Year 1 | Year 2 | Year 3 |
|---|---|---|---|
| Total users (cum.) | `[ILLUSTRATIVE]` 8,000 | 45,000 | 120,000 |
| Paying subs | `[ILLUSTRATIVE]` 250 | 1,800 | 6,000 |
| ARPU (annual) | `[FILL]` | `[FILL]` | `[FILL]` |
| **Subscription revenue** | `[FILL]` | `[FILL]` | `[FILL]` |
| Competition/affiliate rev | `[FILL]` | `[FILL]` | `[FILL]` |
| **Total revenue** | `[FILL]` | `[FILL]` | `[FILL]` |
| Gross margin % | `[ILLUSTRATIVE]` 78% | 80% | 82% |
| Operating cost | `[FILL]` | `[FILL]` | `[FILL]` |
| **Net / burn** | `[FILL]` | `[FILL]` | `[FILL]` |

💬 *Show a **path to break-even** and a **sensitivity** (base / conservative / optimistic). Judges reward "here's when we're cash-flow positive under conservative assumptions" over a big Year-3 number.*

---

## 18. Risks & mitigations

💬 *Volunteering risks (with mitigations) builds huge trust. Never let a judge find a risk you pretended didn't exist.*

| Risk | Mitigation |
|---|---|
| **Regulatory — "is this a broker? do you need a license?"** | **No.** WOWS is a **simulation + education** product: no real money, no custody, no order routing (verifiable in the code/architecture). This keeps you outside broker-dealer licensing. When users go real, you *refer* to a licensed broker. `[FILL: confirm local rules on financial-education/advice + data/privacy]`. Add clear "not financial advice" disclaimers. |
| **Monetizing low-income users** | Local pricing, genuinely useful free tier, non-subscription revenue (competitions, affiliate, B2B2C) so revenue ≠ only end-user wallets. |
| **AI cost / accuracy** | Multi-model failover to cheaper models ✅, free-tier query caps, disclaimers that AI is educational not advice. |
| **Market-data cost & licensing at scale** | Tiered data (delayed free / real-time paid), negotiate volume pricing, cache aggressively `[FILL]`. |
| **Single-founder / key-person risk** | Documented, clean codebase; hiring plan; advisors. |
| **Incumbent enters your market** | Speed + local trust + community + licensed-charts head start; be the local brand before they localize. |
| **Trust in a scam-wary market** | "No real money, ever" is a *feature* — safety is your brand. Transparent, education-first positioning. |
| **Data privacy** | Consent-based, aggregate-only for any data product; comply with `[FILL: local data law]`. |

---

## 19. The ask (if the competition expects one)

💬 *Even if there's no cash prize, state what you'd do with support. Tie the ask to milestones, not vibes.*

> "We're raising / seeking `[FILL: amount or support]` to `[FILL: reach N users / launch billing / localize / run the first regional competition]` over `[FILL: N]` months. Specifically: `[FILL: % to growth, % to one engineer hire, % to data/AI costs, % to localization]`. This gets us to `[FILL: milestone — e.g. first $X MRR / N paying users / break-even path]`."

---

## 20. Metrics glossary (so your plan uses terms correctly)

- **TAM/SAM/SOM** — total / serviceable / obtainable market.
- **ARPU** — average revenue per (paying) user.
- **CAC** — customer acquisition cost.
- **LTV** — lifetime value of a customer.
- **Churn** — % of subscribers lost per period.
- **Conversion** — % of free users who become paid.
- **DAU/WAU/MAU** — daily/weekly/monthly active users.
- **MRR/ARR** — monthly/annual recurring revenue.
- **Gross margin** — revenue minus variable cost, as a %.
- **Freemium** — free core product, paid upgrades.
- **B2B2C** — you sell to a business (school/broker) that serves the end consumer.

---

## 21. Sourcing checklist — numbers you must go get (and cite)

💬 *Judges trust cited numbers. Spend an evening pulling these and footnote every one.*

- [ ] `[FILL: region]` population + smartphone/internet penetration (source: national statistics / GSMA / DataReportal-type reports).
- [ ] Size/growth of the young/middle-class demographic.
- [ ] Any local retail-investing or financial-literacy statistic or survey.
- [ ] Local competitor list + their weaknesses (do a real scan).
- [ ] Local pricing anchors (what a streaming sub / data pack / coffee costs) → sets your price points.
- [ ] Any government/education financial-literacy initiative (tailwind + B2B2C hook).
- [ ] Your own beta metrics from MongoDB (users, trades, AI queries, waitlist).
- [ ] Global "AI in fintech / retail investing growth" data point or two (for "why now").

---

## 22. Quick self-check before you present

- [ ] Does the first 30 seconds make a judge think "wait, this actually *works*"? (Lead with the working product + licensed charts.)
- [ ] Is every number either sourced or clearly labeled as an assumption?
- [ ] Have I named real competitors and a specific wedge I win?
- [ ] Is there ONE memorable line? ("Flight-simulator for investing.")
- [ ] Did I volunteer the regulatory answer before being asked?
- [ ] Does the model show a believable, bottom-up path — not just a big Year-3 number?
- [ ] Can I demo it live on my phone if asked? (You can. Offer to.)

---

*See `docs/PITCH_ASSETS.md` for the elevator pitches, slide-by-slide deck outline, live-demo script, and judge Q&A prep bank.*
