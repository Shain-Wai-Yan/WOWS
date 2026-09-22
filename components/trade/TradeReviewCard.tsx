'use client';

import React, { useEffect, useRef, useState } from 'react';
import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  Bot,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  Info,
  Target,
  Copy,
  Check,
  RefreshCw,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';

export interface TradeReviewCardProps {
  content: string;
  createdAt?: string;
  model?: string;
  isStreaming?: boolean;
  onRegenerate?: () => void;
}

function extractText(node: React.ReactNode): string {
  if (typeof node === 'string') return node;
  if (typeof node === 'number') return String(node);
  if (!node) return '';
  if (Array.isArray(node)) return node.map(extractText).join('');
  if (React.isValidElement(node) && (node.props as { children?: React.ReactNode })?.children) {
    return extractText((node.props as { children?: React.ReactNode }).children);
  }
  return '';
}

function SectionHeading({ children }: { children: React.ReactNode }) {
  const text = extractText(children).trim();
  const lower = text.toLowerCase();

  let icon = <Sparkles className="h-3.5 w-3.5 text-amber-500 shrink-0" />;
  let badgeStyle = 'text-text-primary border-hairline bg-surface-2';

  if (lower.includes('strength') || lower.includes('positive') || lower.includes('win')) {
    icon = <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />;
    badgeStyle = 'text-emerald-600 dark:text-emerald-400 border-emerald-500/25 bg-emerald-500/10';
  } else if (lower.includes('mistake') || lower.includes('error') || lower.includes('weakness') || lower.includes('loss')) {
    icon = <AlertTriangle className="h-3.5 w-3.5 text-rose-500 shrink-0" />;
    badgeStyle = 'text-rose-600 dark:text-rose-400 border-rose-500/25 bg-rose-500/10';
  } else if (lower.includes('missing')) {
    icon = <Info className="h-3.5 w-3.5 text-amber-500 shrink-0" />;
    badgeStyle = 'text-amber-600 dark:text-amber-400 border-amber-500/25 bg-amber-500/10';
  } else if (lower.includes('habit') || lower.includes('next') || lower.includes('action') || lower.includes('rule')) {
    icon = <Target className="h-3.5 w-3.5 text-sky-500 shrink-0" />;
    badgeStyle = 'text-sky-600 dark:text-sky-400 border-sky-500/25 bg-sky-500/10';
  }

  return (
    <div className="mt-3.5 mb-2 flex items-center gap-2 border-b border-hairline/60 pb-1.5 first:mt-0">
      <div className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-bold tracking-wider uppercase border shadow-2xs ${badgeStyle}`}>
        {icon}
        <span>{text}</span>
      </div>
    </div>
  );
}

const REVIEW_MD_COMPONENTS: Components = {
  h1: ({ children }) => <SectionHeading>{children}</SectionHeading>,
  h2: ({ children }) => <SectionHeading>{children}</SectionHeading>,
  h3: ({ children }) => <SectionHeading>{children}</SectionHeading>,
  h4: ({ children }) => <SectionHeading>{children}</SectionHeading>,
  p: ({ children }) => (
    <p className="text-[12px] leading-relaxed text-text-body mb-2.5 last:mb-0">
      {children}
    </p>
  ),
  ul: ({ children }) => (
    <ul className="my-2 space-y-1.5 pl-0 list-none">
      {children}
    </ul>
  ),
  ol: ({ children }) => (
    <ol className="my-2 space-y-1.5 pl-4 list-decimal text-[12px] text-text-body">
      {children}
    </ol>
  ),
  li: ({ children }) => (
    <li className="flex items-start gap-2.5 text-[12px] leading-relaxed text-text-body">
      <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-amber-500/80 shrink-0" aria-hidden="true" />
      <div className="flex-1 min-w-0">{children}</div>
    </li>
  ),
  code: ({ children, className }) => {
    const isInline = !className?.includes('language-');
    if (isInline) {
      return (
        <code className="rounded bg-surface-3 px-1.5 py-0.5 font-mono text-[11px] font-medium text-amber-600 dark:text-amber-400 border border-hairline">
          {children}
        </code>
      );
    }
    return (
      <pre className="my-2 overflow-x-auto rounded-lg bg-surface-deep p-2.5 font-mono text-xs text-text-primary border border-hairline">
        <code>{children}</code>
      </pre>
    );
  },
  strong: ({ children }) => (
    <strong className="font-semibold text-text-primary">
      {children}
    </strong>
  ),
  em: ({ children }) => (
    <em className="italic text-text-secondary">
      {children}
    </em>
  ),
  blockquote: ({ children }) => (
    <blockquote className="my-2 rounded-r-md border-l-2 border-amber-500/60 bg-amber-500/5 px-3 py-1.5 text-[11.5px] italic text-text-secondary">
      {children}
    </blockquote>
  ),
  a: ({ children, href }) => (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="text-brand-500 hover:underline"
    >
      {children}
    </a>
  ),
};

export default function TradeReviewCard({
  content,
  createdAt,
  model = 'gemini-3.5-flash-lite',
  isStreaming = false,
  onRegenerate,
}: TradeReviewCardProps) {
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);
  useEffect(() => () => {
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
  }, []);

  const handleCopy = async () => {
    if (!content) return;
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      toast.success('AI review copied to clipboard');
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Could not copy review');
    }
  };

  return (
    <div className="mt-3 max-w-3xl rounded-xl border border-hairline bg-surface-1/90 dark:bg-surface-2/70 p-4 shadow-xs backdrop-blur-sm transition-all duration-200">
      {/* Card Header */}
      <div className="flex items-center justify-between border-b border-hairline pb-2.5 mb-3">
        <div className="flex items-center gap-2">
          <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-500">
            <Bot className="h-3.5 w-3.5" />
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[12px] font-bold text-text-primary">Schema AI Coach</span>
            <span className="rounded-full bg-surface-3 px-2 py-0.5 text-[10px] font-medium text-text-muted border border-hairline">
              {model}
            </span>
            {createdAt && (
              <span className="text-[10px] text-text-muted hidden sm:inline">
                {new Date(createdAt).toLocaleDateString(undefined, {
                  month: 'short',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            className="h-6 px-2 text-[10px] text-text-muted hover:text-text-primary gap-1"
            onClick={handleCopy}
            title="Copy review text"
          >
            {copied ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </Button>
          {onRegenerate && !isStreaming && (
            <Button
              variant="ghost"
              size="sm"
              className="h-6 px-2 text-[10px] text-text-muted hover:text-text-primary gap-1"
              onClick={onRegenerate}
              title="Re-analyze trade"
            >
              <RefreshCw className="h-3 w-3" />
              <span className="hidden sm:inline">Re-analyze</span>
            </Button>
          )}
        </div>
      </div>

      {/* Markdown Content */}
      <div className="relative">
        <ReactMarkdown remarkPlugins={[remarkGfm]} components={REVIEW_MD_COMPONENTS}>
          {content}
        </ReactMarkdown>
        {isStreaming && (
          <span className="inline-block w-1.5 h-3.5 ml-1 bg-amber-500 animate-pulse align-middle" />
        )}
      </div>
    </div>
  );
}
