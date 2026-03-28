import AIAnalyst from "@/components/AIAnalyst";
import { Metadata } from "next";

export const metadata: Metadata = {
  title: "AI Market Analyst",
  description: "Get AI-powered stock insights and market analysis. Ask about trends, company performance, or your watchlist for real-time intelligence.",
  alternates: {
    canonical: "/ai-analyst",
  },
};

export default function AIAnalystPage() {
  return <AIAnalyst />;
}
