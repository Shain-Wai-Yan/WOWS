import AIAnalyst from "@/components/AIAnalyst";
import { Metadata } from "next";
import { buildMetadata } from "@/lib/seo";

// Auth-gated: crawlers get a 307 to /sign-in. See the note on /trade — this
// becomes an indexable marketing page in Phase 4.
export const metadata: Metadata = buildMetadata({
  title: "AI Market Analyst",
  description: "Get AI-powered stock insights and market analysis. Ask about trends, company performance, or your watchlist for real-time intelligence.",
  path: "/ai-analyst",
  noindex: true,
});

export default function AIAnalystPage() {
  return <AIAnalyst />;
}
