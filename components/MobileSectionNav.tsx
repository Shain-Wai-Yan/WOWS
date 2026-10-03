'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  Compass,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  X,
  Layers,
  Sparkles,
  Activity,
  TrendingUp,
  LayoutGrid,
  Newspaper,
  Globe,
  Zap,
  Coins,
  Search,
  LineChart,
} from 'lucide-react';
import { cn } from '@/lib/utils';

export type NavIconName =
  | 'activity'
  | 'trending-up'
  | 'layout-grid'
  | 'newspaper'
  | 'globe'
  | 'zap'
  | 'coins'
  | 'search'
  | 'chart';

export interface MobileNavSection {
  id: string;
  label: string;
  shortLabel?: string;
  iconName: NavIconName;
  badge?: string;
  description?: string;
}

const ICON_MAP: Record<NavIconName, React.ComponentType<{ className?: string }>> = {
  'activity': Activity,
  'trending-up': TrendingUp,
  'layout-grid': LayoutGrid,
  'newspaper': Newspaper,
  'globe': Globe,
  'zap': Zap,
  'coins': Coins,
  'search': Search,
  'chart': LineChart,
};

interface MobileSectionNavProps {
  sections: MobileNavSection[];
  className?: string;
}

/**
 * MobileSectionNav: A sleek, floating right-side thumb navigator for mobile dashboards.
 *
 * Solves the problem of getting trapped in touch-intercepting widgets (TradingView charts,
 * interactive heatmaps, nested news scroll feeds) on small mobile screens.
 *
 * Features:
 * 1. Compact vertical thumb rail pinned to the right screen edge.
 * 2. Real-time scroll spy highlighting the currently viewed section.
 * 3. 1-tap smooth scrolling with sticky header offset correction.
 * 4. Expandable bottom sheet drawer for full section exploration.
 * 5. Quick Back-To-Top and Next Section jump controls.
 * 6. Minimizable into a floating micro-pill for 100% unobstructed viewing.
 */
export default function MobileSectionNav({ sections, className }: MobileSectionNavProps) {
  const [mounted, setMounted] = useState(false);
  const [activeId, setActiveId] = useState<string>(sections[0]?.id || '');
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Smooth scroll to a target section with sticky-header offset
  const scrollToSection = useCallback((id: string) => {
    const element = document.getElementById(id);
    if (!element) return;

    const HEADER_OFFSET = 68; // Height of sticky header + safe margin
    const rect = element.getBoundingClientRect();
    const targetY = rect.top + window.scrollY - HEADER_OFFSET;

    window.scrollTo({
      top: Math.max(0, targetY),
      behavior: 'smooth',
    });

    setActiveId(id);
    setIsDrawerOpen(false);
  }, []);

  const scrollToTop = useCallback(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setIsDrawerOpen(false);
  }, []);

  const scrollToNextSection = useCallback(() => {
    const currentIndex = sections.findIndex((s) => s.id === activeId);
    const nextIndex = currentIndex < sections.length - 1 ? currentIndex + 1 : 0;
    if (sections[nextIndex]) {
      scrollToSection(sections[nextIndex].id);
    }
  }, [activeId, sections, scrollToSection]);

  // Scrollspy & progress calculation
  useEffect(() => {
    const handleScroll = () => {
      const scrollY = window.scrollY;
      setShowBackToTop(scrollY > 280);

      // Document scroll progress percentage
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      if (docHeight > 0) {
        setScrollProgress(Math.min(100, Math.max(0, Math.round((scrollY / docHeight) * 100))));
      }

      // Find section currently in view
      const HEADER_OFFSET = 120;
      let currentSection = sections[0]?.id || '';

      for (const section of sections) {
        const el = document.getElementById(section.id);
        if (el) {
          const rect = el.getBoundingClientRect();
          if (rect.top <= HEADER_OFFSET) {
            currentSection = section.id;
          }
        }
      }

      setActiveId(currentSection);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();

    return () => {
      window.removeEventListener('scroll', handleScroll);
    };
  }, [sections]);

  // Lock body scroll when drawer is open
  useEffect(() => {
    if (isDrawerOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isDrawerOpen]);

  const activeIndex = sections.findIndex((s) => s.id === activeId);
  const activeSection = sections[activeIndex] || sections[0];

  return (
    <>
      {/* ── Floating Right Rail (Mobile Only: sm:hidden) ── */}
      <aside
        aria-label="Dashboard mobile quick navigator"
        className={cn(
          'fixed right-2 top-1/2 -translate-y-1/2 z-[60] sm:hidden transition-all duration-300',
          className
        )}
      >
        {isMinimized ? (
          /* Minimized Micro Pill Button */
          <button
            type="button"
            onClick={() => setIsMinimized(false)}
            aria-label="Expand dashboard navigator"
            className="flex items-center gap-1 rounded-full border border-hairline bg-surface-1/90 px-2.5 py-1.5 text-xs text-text-primary shadow-elev-2 backdrop-blur-xl hover:bg-surface-2 active:scale-95 transition-all"
          >
            <Compass className="h-3.5 w-3.5 text-accent-ink animate-spin-slow" />
            <span className="text-[10px] font-mono font-semibold">
              {activeIndex + 1}/{sections.length}
            </span>
          </button>
        ) : (
          /* Expanded Sleek Vertical Thumb Rail */
          <div className="flex flex-col items-center gap-1.5 rounded-2xl border border-hairline/80 bg-surface-1/90 p-1.5 shadow-elev-2 backdrop-blur-xl">
            {/* Top: Drawer Menu Launcher with Progress Dot */}
            <button
              type="button"
              onClick={() => setIsDrawerOpen(true)}
              aria-label="Open all dashboard sections menu"
              title="Dashboard Sections Menu"
              className="relative flex h-8 w-8 items-center justify-center rounded-xl bg-surface-2/80 text-text-primary transition-all hover:bg-surface-2 active:scale-90"
            >
              <Compass className="h-4 w-4 text-accent-ink" />
              {/* Progress ring or dot */}
              <span className="absolute -top-0.5 -right-0.5 flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full rounded-full bg-accent-ink/60 animate-ping" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-accent-ink" />
              </span>
            </button>

            {/* Micro Section Indicators / Direct Jump Buttons */}
            <div className="flex flex-col items-center gap-1 py-1">
              {sections.map((section, idx) => {
                const IconComponent = (section.iconName && ICON_MAP[section.iconName]) || Activity;
                const isActive = section.id === activeId;

                return (
                  <button
                    key={section.id}
                    type="button"
                    onClick={() => scrollToSection(section.id)}
                    aria-label={`Jump to ${section.label}`}
                    title={section.label}
                    className={cn(
                      'group relative flex h-7.5 w-7.5 items-center justify-center rounded-xl transition-all duration-200 active:scale-90',
                      isActive
                        ? 'bg-accent-ink text-surface-0 shadow-sm ring-2 ring-accent-ink/30 scale-105'
                        : 'text-text-muted hover:text-text-primary hover:bg-surface-2/60'
                    )}
                  >
                    <IconComponent className="h-3.5 w-3.5" />

                    {/* Active Pill Rail Indicator on left side */}
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="absolute -left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-1 rounded-full bg-accent-ink shadow-xs"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Quick Actions Strip */}
            <div className="flex flex-col items-center gap-1 pt-1 border-t border-hairline/60">
              {/* Next Section Button */}
              <button
                type="button"
                onClick={scrollToNextSection}
                title="Next section"
                aria-label="Scroll to next section"
                className="flex h-6.5 w-6.5 items-center justify-center rounded-lg text-text-muted hover:text-text-primary hover:bg-surface-2/60 transition-colors"
              >
                <ChevronDown className="h-3.5 w-3.5" />
              </button>

              {/* Scroll to Top (When scrolled down) */}
              {showBackToTop && (
                <button
                  type="button"
                  onClick={scrollToTop}
                  title="Scroll to top"
                  aria-label="Scroll to top of dashboard"
                  className="flex h-6.5 w-6.5 items-center justify-center rounded-lg bg-surface-2/70 text-accent-ink hover:bg-surface-2 transition-colors active:scale-90"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
              )}

              {/* Minimize Handle */}
              <button
                type="button"
                onClick={() => setIsMinimized(true)}
                title="Minimize navigator"
                aria-label="Minimize navigator rail"
                className="flex h-5 w-5 items-center justify-center rounded-md text-[9px] font-mono text-text-muted/60 hover:text-text-primary transition-colors"
              >
                ✕
              </button>
            </div>
          </div>
        )}
      </aside>

      {/* ── Full Dashboard Section Drawer (Bottom Sheet) ── */}
      {isDrawerOpen && mounted && typeof document !== 'undefined' && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="mobile-nav-title"
          className="fixed inset-0 z-[70] sm:hidden flex flex-col justify-end"
        >
          {/* Backdrop */}
          <div
            onClick={() => setIsDrawerOpen(false)}
            aria-hidden="true"
            className="fixed inset-0 bg-black/60 backdrop-blur-xs transition-opacity animate-in fade-in duration-200"
          />

          {/* Drawer Panel */}
          <div className="relative z-10 max-h-[85vh] w-full rounded-t-3xl border-t border-hairline bg-surface-1 p-5 pb-safe shadow-elev-3 flex flex-col animate-in slide-in-from-bottom duration-200">
            {/* Drawer Drag Bar */}
            <div className="mx-auto -mt-1 mb-4 h-1.5 w-12 rounded-full bg-hairline-strong/80" />

            {/* Header */}
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-hairline">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-accent-ink/10 text-accent-ink">
                  <Layers className="h-4 w-4" />
                </div>
                <div>
                  <h3 id="mobile-nav-title" className="text-sm font-semibold text-text-primary">
                    Dashboard Navigator
                  </h3>
                  <p className="text-[11px] text-text-muted">
                    Quickly jump past charts & widgets
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsDrawerOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-xl border border-hairline bg-surface-2/60 text-text-muted hover:text-text-primary transition-colors"
                aria-label="Close navigation drawer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Progress status */}
            <div className="py-2.5 flex items-center justify-between text-xs font-mono text-text-muted">
              <span>Position: {activeIndex + 1} of {sections.length}</span>
              <span className="text-accent-ink">{scrollProgress}% viewed</span>
            </div>

            {/* Sections Scrollable List */}
            <div className="flex-1 overflow-y-auto space-y-2 py-2 max-h-[50vh] pr-0.5">
              {sections.map((section, idx) => {
                const IconComponent = (section.iconName && ICON_MAP[section.iconName]) || Activity;
                const isActive = section.id === activeId;

                return (
                  <button
                    key={section.id}
                    type="button"
                    onClick={() => scrollToSection(section.id)}
                    className={cn(
                      'group w-full flex items-center justify-between gap-3 p-3 rounded-xl border transition-all duration-150 text-left cursor-pointer active:scale-98',
                      isActive
                        ? 'border-accent-ink/40 bg-accent-ink/10 shadow-xs'
                        : 'border-hairline bg-surface-2/30 hover:bg-surface-2/80'
                    )}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={cn(
                          'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors',
                          isActive
                            ? 'bg-accent-ink text-surface-0'
                            : 'bg-surface-2 text-text-secondary group-hover:text-text-primary'
                        )}
                      >
                        <IconComponent className="h-4 w-4" />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span
                            className={cn(
                              'text-xs font-semibold truncate',
                              isActive ? 'text-accent-ink font-bold' : 'text-text-primary'
                            )}
                          >
                            {section.label}
                          </span>
                          {section.badge && (
                            <span className="rounded bg-surface-3 px-1.5 py-0.2 text-[9px] font-mono text-text-muted uppercase">
                              {section.badge}
                            </span>
                          )}
                        </div>
                        {section.description && (
                          <p className="text-[11px] text-text-muted truncate mt-0.5">
                            {section.description}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0 text-text-muted">
                      {isActive ? (
                        <span className="rounded-full bg-accent-ink/20 px-2 py-0.5 text-[10px] font-mono font-medium text-accent-ink">
                          Active
                        </span>
                      ) : (
                        <ChevronRight className="h-4 w-4 text-text-muted/60 group-hover:text-text-primary transition-colors" />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Quick Actions Footer */}
            <div className="pt-3 border-t border-hairline grid grid-cols-2 gap-2 text-xs font-medium">
              <button
                type="button"
                onClick={scrollToTop}
                className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border border-hairline bg-surface-2/60 hover:bg-surface-2 text-text-primary transition-colors active:scale-95"
              >
                <ArrowUp className="h-3.5 w-3.5 text-accent-ink" />
                <span>Top of Page</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const lastSection = sections[sections.length - 1];
                  if (lastSection) scrollToSection(lastSection.id);
                }}
                className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border border-hairline bg-surface-2/60 hover:bg-surface-2 text-text-primary transition-colors active:scale-95"
              >
                <ChevronDown className="h-3.5 w-3.5 text-accent-ink" />
                <span>Latest News</span>
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
