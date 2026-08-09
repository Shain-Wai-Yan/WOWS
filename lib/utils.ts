import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const getDateRange = (days: number) => {
  const to = new Date();
  const from = new Date(to);
  from.setDate(to.getDate() - days);
  return {
    to: to.toISOString().split('T')[0],
    from: from.toISOString().split('T')[0],
  };
};

export const validateArticle = (article: RawNewsArticle): boolean =>
    Boolean(article.headline && article.summary && article.url && article.datetime);

const ARTICLE_SUMMARY_LIMIT = { company: 200, market: 150 } as const;

/** Normalizes a Finnhub article into the shape the UI/email layer renders. */
export const formatArticle = (
    article: RawNewsArticle,
    isCompanyNews: boolean,
    symbol?: string,
    index = 0,
): MarketNewsArticle => {
  const limit = isCompanyNews ? ARTICLE_SUMMARY_LIMIT.company : ARTICLE_SUMMARY_LIMIT.market;
  return {
    id: isCompanyNews ? Date.now() + index : article.id,
    headline: article.headline!.trim(),
    summary: `${article.summary!.trim().slice(0, limit)}...`,
    source: article.source ?? (isCompanyNews ? 'Company News' : 'Market News'),
    url: article.url!,
    datetime: article.datetime!,
    image: article.image ?? '',
    category: isCompanyNews ? 'company' : (article.category ?? 'general'),
    related: isCompanyNews ? symbol! : (article.related ?? ''),
  };
};

export const formatPrice = (price: number) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
  }).format(price);

export const formatDate = (date: string | number | Date) =>
  new Date(date).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

export const getFormattedTodayDate = () =>
  new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  });
