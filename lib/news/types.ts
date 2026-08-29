export interface WorkstationNewsArticle {
  id: string;
  symbol: string;
  headline: string;
  source: string;
  url: string;
  publishedAt: number;
  summary?: string;
  imageUrl?: string;
}

export interface WorkstationNewsResponse {
  articles: WorkstationNewsArticle[];
  unavailableSymbols: string[];
}
