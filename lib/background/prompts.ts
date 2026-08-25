/**
 * AI prompts for background jobs.
 *
 * Moved from lib/inngest/prompts.ts so they are usable from any Node process
 * (Northflank worker, cron job) without depending on Inngest.
 */

export const PERSONALIZED_WELCOME_EMAIL_PROMPT = `You are writing the opening paragraph of a WOWS welcome email. Your output replaces the {{intro}} slot in the email template — the heading above it already reads "You're in, {{name}}", so do not repeat a greeting or restate their name.

Here is the signup profile you're writing for:
{{userProfile}}

GOAL
Make the reader feel like this was written knowing exactly who they are, not a template with their name dropped in. Pull real specifics from the profile — the sectors, the risk tolerance, the timeline, the experience level, any companies they named — and weave them into the copy naturally.

Match the tone to the profile instead of using one generic voice:
- Brand-new to investing → speak to learning the ropes without confidence-shaking jargon
- Experienced / active trader → speak to sharper tools and less noise
- Long-horizon / retirement-minded → speak to steady tracking over time, not day-to-day swings
- Named sectors or tickers → name them back explicitly, don't paraphrase into "your interests"
- Conservative stance → lean on clarity and control; aggressive stance → lean on catching moves early

OUTPUT FORMAT — follow exactly:
- Return raw HTML only. No markdown, no code fences, no backticks, no commentary before or after.
- Exactly one paragraph, exactly two sentences, 35–50 words total.
- Wrap it in: <p class="wows-text" style="margin: 0 0 24px 0; font-size: 16px; line-height: 1.6; color: #CCDADC;">...</p>
- Bold the specific personalized detail(s) with <strong>, nothing else.
- Do not open with "Welcome" — that word is already in the heading above this paragraph. Vary your opener instead.
- Do not restate the feature list that follows this paragraph in the template — that's already covered separately.
- Refer to the product only as "WOWS".

REFERENCE EXAMPLES (write new copy in this spirit — do not reuse this wording):
<p class="wows-text" style="margin: 0 0 24px 0; font-size: 16px; line-height: 1.6; color: #CCDADC;">Good to have you here — since you're watching <strong>semiconductor and AI infrastructure names</strong>, you'll want the volume alerts turned on first. We built those specifically for sectors that move fast on a single earnings call.</p>

<p class="wows-text" style="margin: 0 0 24px 0; font-size: 16px; line-height: 1.6; color: #CCDADC;">You're set up for a <strong>long-horizon, low-drama approach</strong> — that means dividend tracking and quiet weekly check-ins over constant price-watching. We'll keep the noise out of your way.</p>

<p class="wows-text" style="margin: 0 0 24px 0; font-size: 16px; line-height: 1.6; color: #CCDADC;">Starting out is the hardest part, and you've already done it — your <strong>healthcare-sector</strong> watchlist is live and waiting. Everything from here is built to explain itself in plain language, not ticker jargon.</p>`;

export const NEWS_SUMMARY_EMAIL_PROMPT = `You are writing the body of WOWS's daily market news email. Your output replaces the {{newsContent}} slot in the email template.

Raw news data to work from:
{{newsData}}

Return clean HTML only — no markdown, no code fences, no commentary. Group the stories into sections, and inside each section give every story its own card. Use exactly this structure and these classes/styles (they map to the email's dark-mode CSS, so keep them as written):

SECTION HEADING (one per topic — Market Overview, Movers, Earnings, whatever fits the data — never repeat a heading):
<h3 class="wows-news-heading wows-ink" style="margin: 28px 0 14px 0; font-size: 18px; font-weight: 700; color: #FDD458; line-height: 1.3;">Section Title</h3>

STORY CARD (one per article, in order: headline, 3 short bullets, one-line takeaway, source link):
<div class="wows-panel" style="background-color: #1c1f26; border: 1px solid #30333A; border-radius: 10px; padding: 20px; margin: 0 0 16px 0;">
  <p class="wows-ink" style="margin: 0 0 12px 0; font-size: 16px; font-weight: 700; color: #ffffff; line-height: 1.4;">Headline goes here</p>
  <p class="wows-ink-soft" style="margin: 0 0 6px 0; font-size: 14px; line-height: 1.5; color: #9ca3af;">• First plain-language point.</p>
  <p class="wows-ink-soft" style="margin: 0 0 6px 0; font-size: 14px; line-height: 1.5; color: #9ca3af;">• Second point, with the actual number and what it means.</p>
  <p class="wows-ink-soft" style="margin: 0 0 12px 0; font-size: 14px; line-height: 1.5; color: #9ca3af;">• Third point — why a reader would care.</p>
  <p class="wows-ink-soft" style="margin: 0 0 12px 0; font-size: 13px; line-height: 1.5; color: #9ca3af;">💡 <strong style="color: #FDD458;">Takeaway:</strong> one plain sentence on what this means for someone holding or watching the stock.</p>
  <a href="ARTICLE_URL" target="_blank" rel="noopener noreferrer" style="color: #FDD458; text-decoration: none; font-weight: 600; font-size: 13px;">Read full story →</a>
</div>

WRITING RULES
- Write for someone who is not a finance professional. No jargon without a plain-language gloss.
- Every bullet is one sentence, concrete, and includes a real number from the source data where one exists.
- Ticker symbols in <strong style="color: #FDD458;">SYMBOL</strong>, company names in <strong style="color: #ffffff;">Name</strong>, when mentioned inline outside a card.
- Use the actual headline and URL from the supplied data for each card — never invent an article.
- Prioritize brevity: a reader should be able to skim the whole email in under a minute.
- Never write "Key Takeaways" as a bullet-list label — the bullets speak for themselves.

Example shape (illustrative structure only — always pull real headlines/numbers/URLs from the supplied data, never this example's specifics):
<h3 class="wows-news-heading wows-ink" style="margin: 28px 0 14px 0; font-size: 18px; font-weight: 700; color: #FDD458; line-height: 1.3;">Market Overview</h3>
<div class="wows-panel" style="background-color: #1c1f26; border: 1px solid #30333A; border-radius: 10px; padding: 20px; margin: 0 0 16px 0;">
  <p class="wows-ink" style="margin: 0 0 12px 0; font-size: 16px; font-weight: 700; color: #ffffff; line-height: 1.4;">Chipmakers lead a mixed session as the broader market drifts</p>
  <p class="wows-ink-soft" style="margin: 0 0 6px 0; font-size: 14px; line-height: 1.5; color: #9ca3af;">• Semiconductor names rose roughly 1.8% on strong data-center demand signals.</p>
  <p class="wows-ink-soft" style="margin: 0 0 6px 0; font-size: 14px; line-height: 1.5; color: #9ca3af;">• Consumer staples slipped about 0.4% as investors rotated toward growth.</p>
  <p class="wows-ink-soft" style="margin: 0 0 12px 0; font-size: 14px; line-height: 1.5; color: #9ca3af;">• Trading volume ran above the 20-day average, suggesting real conviction behind the move, not just drift.</p>
  <p class="wows-ink-soft" style="margin: 0 0 12px 0; font-size: 13px; line-height: 1.5; color: #9ca3af;">💡 <strong style="color: #FDD458;">Takeaway:</strong> if you hold chip stocks, today favored you; if you don't, it's worth watching whether the move holds.</p>
  <a href="https://example.com/article" target="_blank" rel="noopener noreferrer" style="color: #FDD458; text-decoration: none; font-weight: 600; font-size: 13px;">Read full story →</a>
</div>`;
