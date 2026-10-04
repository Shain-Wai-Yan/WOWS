'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  Bookmark,
  Check,
  Eye,
  EyeOff,
  Layers,
  Loader2,
  Plus,
  Search,
  Settings,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import type {
  EntityId,
  IChartingLibraryWidget,
  IChartWidgetApi,
} from '@/public/charting_library/charting_library';
import { authClient } from '@/lib/better-auth/client';
import { IndicatorManager } from '@/lib/chart/indicators/indicator-manager';
import { CURATED_INDICATOR_PRESETS } from '@/lib/chart/indicators/indicator-presets';
import type {
  ActiveStudyInfo,
  IndicatorPreset,
  UserIndicatorSet,
} from '@/lib/chart/indicators/indicator-types';
import {
  getUserIndicatorTemplates,
  saveUserIndicatorTemplate,
  deleteUserIndicatorTemplate,
} from '@/lib/actions/indicator-template.actions';
import useIsMobileLandscape from '@/hooks/useIsMobileLandscape';
import { toast } from 'sonner';

interface IndicatorModalProps {
  open: boolean;
  onClose: () => void;
  widget: IChartingLibraryWidget | null;
  chart: IChartWidgetApi | null;
  isWorkstationRoute?: boolean;
  isFullscreen?: boolean;
}

type SidebarSection = 'technicals' | 'suites' | 'my-sets' | 'active';
type TypeFilter = 'All' | 'Indicators' | 'Suites';

export function IndicatorModal({
  open,
  onClose,
  widget,
  chart,
  isWorkstationRoute,
  isFullscreen,
}: IndicatorModalProps) {
  const pathname = usePathname() || '/charts';
  const isFullMode = Boolean(
    isWorkstationRoute !== undefined
      ? isWorkstationRoute || isFullscreen
      : pathname.startsWith('/workstation') || isFullscreen
  );
  const router = useRouter();
  const { data: session } = authClient.useSession();
  const isMobileLandscape = useIsMobileLandscape();

  const [activeSection, setActiveSection] = useState<SidebarSection>('technicals');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeStudies, setActiveStudies] = useState<ActiveStudyInfo[]>([]);
  const [userSets, setUserSets] = useState<UserIndicatorSet[]>([]);
  const [newSetName, setNewSetName] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isLoadingSets, setIsLoadingSets] = useState(false);
  const [appliedPresetId, setAppliedPresetId] = useState<string | null>(null);
  const [bookmarkedPresetId, setBookmarkedPresetId] = useState<string | null>(null);
  const [replaceExisting, setReplaceExisting] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);

  // Load saved templates: from cloud if logged in, else from local storage
  const loadUserTemplates = useCallback(async () => {
    if (session?.user) {
      setIsLoadingSets(true);
      try {
        const res = await getUserIndicatorTemplates();
        if (res.success && res.templates) {
          setUserSets(
            res.templates.map((t) => ({
              id: t.id,
              name: t.name,
              createdAt: new Date(t.createdAt).getTime(),
              studyCount: t.studyCount,
              studyNames: t.studyNames,
              templateData: t.templateData,
            }))
          );
        }
      } catch (err) {
        console.error('[IndicatorModal] Failed to load templates from cloud:', err);
      } finally {
        setIsLoadingSets(false);
      }
    } else {
      setUserSets(IndicatorManager.getUserSets());
    }
  }, [session?.user]);

  // Sync active studies & user sets when modal opens
  useEffect(() => {
    if (!open || !chart) return;
    setActiveStudies(IndicatorManager.getActiveStudies(chart));
    void loadUserTemplates();
    setSaveSuccess(false);
    setSaveError(null);
  }, [open, chart, loadUserTemplates]);

  // Keyboard-modal semantics: close on Escape, contain Tab navigation, and
  // restore focus to the control that launched the dialog.
  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    const dialog = dialogRef.current;
    const focusTarget = dialog?.querySelector<HTMLElement>('input, button, [href], [tabindex]:not([tabindex="-1"])');
    (focusTarget ?? dialog)?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key !== 'Tab' || !dialog) return;

      const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )).filter((element) => !element.hasAttribute('hidden') && element.getClientRects().length > 0);
      if (focusable.length === 0) {
        e.preventDefault();
        dialog.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      previouslyFocused?.focus();
    };
  }, [open, onClose]);

  const refreshActiveStudies = () => {
    if (chart) {
      setActiveStudies(IndicatorManager.getActiveStudies(chart));
    }
  };

  const handleApplyPreset = async (preset: IndicatorPreset) => {
    if (!widget || !chart) return;
    try {
      const result = await IndicatorManager.applyPreset(widget, chart, preset, replaceExisting);
      refreshActiveStudies();
      if (result.added === 0) {
        toast.error(`"${preset.name}" is unavailable in this chart build.`);
        return;
      }
      if (result.failed > 0) {
        toast.warning(`Added ${result.added} indicator${result.added === 1 ? '' : 's'}; ${result.failed} could not be loaded.`);
      }
      setAppliedPresetId(preset.id);
      setTimeout(() => setAppliedPresetId(null), 1800);
    } catch (err) {
      console.warn('[IndicatorModal] Failed to apply preset:', err);
    }
  };

  const handleApplyUserSet = async (set: UserIndicatorSet) => {
    if (!chart) return;
    try {
      await IndicatorManager.applyUserSet(chart, set, widget);
      refreshActiveStudies();
      setAppliedPresetId(set.id);
      setTimeout(() => setAppliedPresetId(null), 1800);
    } catch (err) {
      console.warn('[IndicatorModal] Failed to apply indicator set:', err);
    }
  };

  // Save current chart indicators as a custom template
  const handleSaveUserSet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chart || !newSetName.trim()) return;

    // Strict guard: unauthenticated users must sign up
    if (!session?.user) {
      router.push(`/sign-up?redirect=${encodeURIComponent(pathname)}`);
      return;
    }

    setIsSaving(true);
    setSaveError(null);

    try {
      const templateData = IndicatorManager.createStudyTemplate(chart);
      if (!templateData) {
        setSaveError('Failed to capture active indicators from chart.');
        setIsSaving(false);
        return;
      }

      const summary = IndicatorManager.getStudySummary(chart);

      const res = await saveUserIndicatorTemplate({
        name: newSetName.trim(),
        templateData,
        studyCount: summary.count,
        studyNames: summary.names,
      });

      if (res.requiresAuth) {
        router.push(`/sign-up?redirect=${encodeURIComponent(pathname)}`);
        setIsSaving(false);
        return;
      }

      if (!res.success || !res.template) {
        setSaveError(res.error || 'Failed to save template to cloud.');
        setIsSaving(false);
        return;
      }

      const newSet: UserIndicatorSet = {
        id: res.template.id,
        name: res.template.name,
        createdAt: new Date(res.template.createdAt).getTime(),
        studyCount: res.template.studyCount,
        studyNames: res.template.studyNames,
        templateData: res.template.templateData,
      };

      setUserSets((prev) => [newSet, ...prev]);
      setNewSetName('');
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 2500);
    } catch (err: unknown) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save template.');
    } finally {
      setIsSaving(false);
    }
  };

  // Bookmark / Save a curated preset directly to cloud
  const handleBookmarkPreset = async (preset: IndicatorPreset) => {
    if (!session?.user) {
      router.push(`/sign-up?redirect=${encodeURIComponent(pathname)}`);
      return;
    }

    try {
      const templateData = {
        name: preset.name,
        studies: preset.studies,
        isPresetDerived: true,
      };

      const res = await saveUserIndicatorTemplate({
        name: preset.name,
        templateData,
        studyCount: preset.studies.length,
        studyNames: preset.studies.map((s) => s.name),
      });

      if (res.success && res.template) {
        const newSet: UserIndicatorSet = {
          id: res.template.id,
          name: res.template.name,
          createdAt: new Date(res.template.createdAt).getTime(),
          studyCount: res.template.studyCount,
          studyNames: res.template.studyNames,
          templateData: res.template.templateData,
        };
        setUserSets((prev) => [newSet, ...prev]);
        setBookmarkedPresetId(preset.id);
        setTimeout(() => setBookmarkedPresetId(null), 2000);
      } else {
        toast.error(res.error || 'Failed to save preset.');
      }
    } catch (e: unknown) {
      console.error('[IndicatorModal] Failed to bookmark preset:', e);
      toast.error('Failed to save preset. Check your connection and try again.');
    }
  };

  const handleDeleteUserSet = async (id: string) => {
    if (session?.user) {
      try {
        const result = await deleteUserIndicatorTemplate(id);
        if (!result.success) {
          toast.error(result.error || 'Failed to delete template.');
          return;
        }
      } catch (err: unknown) {
        console.error('[IndicatorModal] Failed to delete template:', err);
        toast.error('Failed to delete template. Check your connection and try again.');
        return;
      }
    } else {
      IndicatorManager.deleteUserSet(id);
    }
    setUserSets((prev) => prev.filter((s) => s.id !== id));
  };

  const handleToggleVisibility = (id: EntityId) => {
    if (!chart) return;
    IndicatorManager.toggleStudyVisibility(chart, id);
    refreshActiveStudies();
  };

  const handleOpenSettings = (id: EntityId) => {
    if (!chart) return;
    IndicatorManager.openSettings(chart, id);
    onClose();
  };

  const handleRemoveStudy = (id: EntityId) => {
    if (!chart) return;
    IndicatorManager.removeStudy(chart, id);
    refreshActiveStudies();
  };

  // Filter presets based on section, type filter, and search query
  const filteredPresets = useMemo(() => {
    let list = CURATED_INDICATOR_PRESETS;

    if (activeSection === 'suites') {
      list = list.filter((p) => p.type === 'Suite' || p.type === 'Setup' || p.type === 'Strategy');
    } else if (activeSection === 'technicals') {
      if (typeFilter === 'Indicators') {
        list = list.filter((p) => p.type === 'Indicator');
      } else if (typeFilter === 'Suites') {
        list = list.filter((p) => p.type === 'Suite' || p.type === 'Setup' || p.type === 'Strategy');
      }
    }

    if (!searchQuery.trim()) return list;
    const q = searchQuery.toLowerCase();
    return list.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.author?.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.tags?.some((t) => t.toLowerCase().includes(q))
    );
  }, [activeSection, typeFilter, searchQuery]);

  if (!open) return null;

  return (
    <div className={`fixed inset-0 z-[100] flex justify-center p-0 pointer-events-none ${
      isFullMode
        ? 'items-stretch sm:items-center sm:p-4 md:p-6'
        : 'items-end sm:items-center sm:p-4 md:p-6'
    }`}>
      {/* Invisible backdrop — zero shadow, zero dimming, zero blur over the chart/background */}
      <div
        className="fixed inset-0 bg-transparent pointer-events-auto"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="indicator-dialog-title"
        tabIndex={-1}
        className={`relative pointer-events-auto flex flex-col w-full max-w-4xl border border-[var(--neu-rim-dark)] bg-[var(--neu-surface)] neu-card overflow-hidden text-gray-100 ${
        isMobileLandscape
          ? '!h-[calc(100dvh-12px)] !max-h-[calc(100dvh-12px)] !max-w-[calc(100vw-24px)] !rounded-xl !border !border-[var(--neu-rim-dark)]'
          : isFullMode
            ? 'h-[100dvh] max-h-[100dvh] rounded-none sm:rounded-2xl sm:h-[82vh] sm:max-h-[740px] border-0 sm:border'
            : 'h-[75dvh] sm:h-[82vh] max-h-[calc(100dvh-5.5rem)] sm:max-h-[740px] rounded-t-2xl sm:rounded-2xl border-t sm:border'
      }`}
      >

        {isMobileLandscape ? (
          /* Dedicated Mobile Landscape Overhaul: 2-Column Sidebar + Content Layout */
          <div className="flex flex-row h-full w-full min-h-0 overflow-hidden">
            {/* Left Navigation Sidebar */}
            <aside className="w-48 shrink-0 flex flex-col border-r border-hairline bg-surface-2/40 p-2 justify-between">
              <div className="space-y-1">
                {/* Title Badge */}
                <div className="flex items-center gap-1.5 px-2 py-1 mb-1">
                  <span className="flex h-5 w-5 items-center justify-center rounded bg-blue-500/15 text-blue-400">
                    <TrendingUp className="h-3 w-3" />
                  </span>
                  <span id="indicator-dialog-title" className="text-[11px] font-bold text-gray-100 tracking-tight">Indicators &amp; Presets</span>
                </div>

                {/* Vertical Tabs */}
                {[
                  { id: 'technicals', label: 'Technicals', icon: TrendingUp, count: CURATED_INDICATOR_PRESETS.length },
                  { id: 'suites', label: 'Suites & Setups', icon: Layers, badge: 'PRO' },
                  { id: 'my-sets', label: 'My Sets', icon: Bookmark, count: userSets.length },
                  { id: 'active', label: 'Active on Chart', icon: Settings, count: activeStudies.length },
                ].map((tab) => {
                  const Icon = tab.icon;
                  const isCurrent = activeSection === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveSection(tab.id as SidebarSection)}
                      className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-[11px] font-semibold transition-colors ${
                        isCurrent
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'text-zinc-400 hover:bg-surface-3 hover:text-gray-100'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 truncate">
                        <Icon className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{tab.label}</span>
                      </div>
                      {tab.badge && (
                        <span className="rounded bg-blue-500/20 px-1 py-0.2 text-[9px] font-bold text-blue-300">
                          {tab.badge}
                        </span>
                      )}
                      {'count' in tab && tab.count !== undefined && tab.count > 0 && (
                        <span className={`rounded-full px-1.5 py-0.2 text-[9px] font-bold ${
                          isCurrent ? 'bg-white/20 text-white' : 'bg-surface-3 text-zinc-300'
                        }`}>
                          {tab.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Sidebar Footer: Replace checkbox */}
              <div className="pt-2 border-t border-hairline">
                <label className="flex items-center gap-1.5 px-1 text-[10px] text-zinc-400 cursor-pointer hover:text-gray-200 transition-colors">
                  <input
                    type="checkbox"
                    checked={replaceExisting}
                    onChange={(e) => setReplaceExisting(e.target.checked)}
                    className="rounded border-hairline bg-surface-2 accent-blue-600 w-3 h-3"
                  />
                  <span className="truncate">Replace existing</span>
                </label>
              </div>
            </aside>

            {/* Right Main Content */}
            <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden bg-surface-1">
              {/* Single Consolidated Top Header Row */}
              <div className="h-9 shrink-0 px-2.5 py-1 border-b border-hairline bg-surface-1 flex items-center justify-between gap-2">
                <div className="relative flex-1 flex items-center min-w-0">
                  <Search className="absolute left-2.5 h-3.5 w-3.5 text-zinc-400" />
                  <input
                    type="text"
                    placeholder="Search technicals, multi-indicator suites, or tags..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full h-7 rounded-md border border-hairline bg-surface-2 pl-8 pr-6 text-[11px] text-gray-100 placeholder:text-zinc-500 outline-none focus:border-blue-500 transition-colors"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute right-2 text-zinc-400 hover:text-gray-200"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>

                {/* Filter chips inline */}
                {(activeSection === 'technicals' || activeSection === 'suites') && (
                  <div className="flex items-center gap-1 shrink-0">
                    {(['All', 'Indicators', 'Suites'] as TypeFilter[]).map((filter) => (
                      <button
                        key={filter}
                        type="button"
                        onClick={() => setTypeFilter(filter)}
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                          typeFilter === filter
                            ? 'bg-blue-600 text-white'
                            : 'bg-surface-2 text-zinc-400 hover:bg-surface-3 hover:text-gray-100'
                        }`}
                      >
                        {filter}
                      </button>
                    ))}
                  </div>
                )}

                <button
                  type="button"
                  onClick={onClose}
                  className="rounded p-1 text-zinc-400 hover:bg-surface-2 hover:text-gray-100 transition-colors shrink-0"
                  title="Close Indicators"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Landscape Main Content View */}
              <div className="flex-1 overflow-y-auto px-2.5 py-1.5 scrollbar-thin">
                {(activeSection === 'technicals' || activeSection === 'suites') && (
                  <div className="flex flex-col h-full">
                    {/* Compact Table Header */}
                    <div className="flex items-center justify-between px-2 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-zinc-500 border-b border-hairline">
                      <div>SCRIPT / PRESET NAME</div>
                      <div className="text-right">CATEGORY &amp; ACTIONS</div>
                    </div>

                    {/* Compact Rows */}
                    <div className="divide-y divide-hairline overflow-y-auto mt-0.5">
                      {filteredPresets.length === 0 ? (
                        <div className="py-10 text-center text-zinc-500 text-xs">
                          No indicators found matching &quot;{searchQuery}&quot;
                        </div>
                      ) : (
                        filteredPresets.map((preset) => {
                          const isApplied = appliedPresetId === preset.id;
                          const isBookmarked = bookmarkedPresetId === preset.id;
                          return (
                            <div
                              key={preset.id}
                              onClick={() => handleApplyPreset(preset)}
                              className={`group flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md transition-colors cursor-pointer ${
                                isApplied
                                  ? 'bg-blue-500/10 text-blue-400'
                                  : 'hover:bg-surface-2 active:bg-surface-3'
                              }`}
                            >
                              <div className="flex-1 min-w-0 pr-1">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span className="text-[12px] font-semibold text-gray-100 group-hover:text-blue-400 truncate">
                                    {preset.name}
                                  </span>
                                  {preset.badge && (
                                    <span className="shrink-0 rounded bg-blue-500/10 px-1 py-0.2 text-[8px] font-bold text-blue-400 border border-blue-500/20">
                                      {preset.badge}
                                    </span>
                                  )}
                                </div>
                                <span className="text-[10px] text-zinc-400 truncate block">
                                  {preset.category} • {preset.type ?? 'Suite'} {preset.studies.length > 1 && `(${preset.studies.length} indicators)`}
                                </span>
                              </div>

                              <div className="shrink-0 flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleBookmarkPreset(preset);
                                  }}
                                  title={session?.user ? 'Save preset to My Sets' : 'Sign in to save preset'}
                                  className={`flex items-center justify-center rounded p-1 transition-colors ${
                                    isBookmarked
                                      ? 'text-emerald-400 bg-emerald-500/10'
                                      : 'text-zinc-400 hover:text-blue-400 hover:bg-surface-3'
                                  }`}
                                >
                                  {isBookmarked ? <Check className="h-3 w-3" /> : <Bookmark className="h-3 w-3" />}
                                </button>

                                {isApplied ? (
                                  <span className="flex items-center gap-1 rounded bg-emerald-600 px-2 py-0.5 text-[10px] font-semibold text-white">
                                    <Check className="h-2.5 w-2.5" />
                                    <span>Added</span>
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleApplyPreset(preset);
                                    }}
                                    className="flex items-center gap-1 rounded border border-blue-600 text-blue-400 hover:bg-blue-600 hover:text-white px-2 py-0.5 text-[10px] font-semibold transition-all"
                                  >
                                    <Plus className="h-2.5 w-2.5" />
                                    <span>Add</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}

                {/* MY SETS VIEW IN LANDSCAPE */}
                {activeSection === 'my-sets' && (
                  <div className="space-y-2.5">
                    {/* Compact Save Setup Form */}
                    <form
                      onSubmit={handleSaveUserSet}
                      className="rounded-lg border border-hairline bg-surface-2 p-1.5"
                    >
                      <div className="flex items-center gap-1.5">
                        <Bookmark className="h-3.5 w-3.5 text-blue-400 ml-1 shrink-0" />
                        <input
                          type="text"
                          placeholder="Save chart indicators as template..."
                          value={newSetName}
                          onChange={(e) => setNewSetName(e.target.value)}
                          className="flex-1 min-w-0 h-7 rounded-md border border-hairline bg-surface-1 px-2.5 text-[11px] text-gray-100 placeholder:text-zinc-500 outline-none focus:border-blue-500"
                        />
                        <button
                          type="submit"
                          disabled={!newSetName.trim() || isSaving}
                          className="h-7 px-3 rounded-md bg-blue-600 text-[11px] font-semibold text-white hover:bg-blue-500 disabled:opacity-50 flex items-center justify-center gap-1 shrink-0 active:scale-95 shadow-xs"
                        >
                          {isSaving ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : saveSuccess ? (
                            <>
                              <Check className="h-3 w-3 text-white" />
                              <span>Saved!</span>
                            </>
                          ) : (
                            'Save'
                          )}
                        </button>
                      </div>
                      {saveError && <div className="mt-1 text-[10px] text-red-400 px-1">{saveError}</div>}
                    </form>

                    {/* Saved Sets List */}
                    <div className="space-y-1.5">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 px-1">
                        SAVED TEMPLATES ({userSets.length})
                      </div>
                      {userSets.length === 0 ? (
                        <div className="py-6 text-center text-zinc-500 text-xs rounded-lg border border-dashed border-hairline">No saved sets yet.</div>
                      ) : (
                        userSets.map((set) => (
                          <div
                            key={set.id}
                            className="flex items-center justify-between rounded-md border border-hairline bg-surface-1 px-2.5 py-1.5 hover:bg-surface-2 transition"
                          >
                            <div className="min-w-0 flex-1 pr-2">
                              <div className="flex items-center gap-1.5">
                                <span className="text-[12px] font-semibold text-gray-100 truncate">
                                  {set.name}
                                </span>
                                {set.studyCount !== undefined && set.studyCount > 0 && (
                                  <span className="rounded bg-surface-2 px-1.5 py-0.2 text-[9px] font-medium text-zinc-400 border border-hairline shrink-0">
                                    {set.studyCount}
                                  </span>
                                )}
                              </div>
                              {set.studyNames && set.studyNames.length > 0 && (
                                <span className="text-[10px] text-zinc-400 truncate block mt-0.5">
                                  {set.studyNames.join(', ')}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleApplyUserSet(set)}
                                className="rounded bg-blue-600 px-2.5 py-1 text-[10px] font-semibold text-white hover:bg-blue-500 transition active:scale-95 shadow-xs"
                              >
                                Apply
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteUserSet(set.id)}
                                className="rounded p-1 text-zinc-400 hover:bg-red-500/15 hover:text-red-400 transition"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}

                {/* ACTIVE STUDIES VIEW IN LANDSCAPE */}
                {activeSection === 'active' && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between border-b border-hairline pb-1.5 px-1">
                      <span className="text-[11px] font-semibold text-zinc-400">
                        {activeStudies.length} Active on Chart
                      </span>
                      {activeStudies.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            if (!chart) return;
                            IndicatorManager.removeAllStudies(chart);
                            refreshActiveStudies();
                          }}
                          className="text-[11px] font-semibold text-red-400 hover:underline"
                        >
                          Clear All
                        </button>
                      )}
                    </div>

                    {activeStudies.length === 0 ? (
                      <div className="py-8 text-center text-zinc-500 text-xs">No active indicators on chart.</div>
                    ) : (
                      <div className="divide-y divide-hairline rounded-md border border-hairline bg-surface-1">
                        {activeStudies.map((study) => (
                          <div
                            key={String(study.id)}
                            className="flex items-center justify-between px-2.5 py-1.5 hover:bg-surface-2 transition-colors"
                          >
                            <span className="text-[12px] font-medium text-gray-100 truncate pr-2">
                              {study.name}
                            </span>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleToggleVisibility(study.id)}
                                className={`p-1 rounded transition ${
                                  study.isVisible ? 'text-blue-400 hover:bg-blue-500/10' : 'text-zinc-500 hover:bg-surface-3'
                                }`}
                                title={study.isVisible ? 'Hide' : 'Show'}
                              >
                                {study.isVisible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleOpenSettings(study.id)}
                                className="p-1 rounded text-zinc-400 hover:bg-surface-3 hover:text-gray-100"
                                title="Settings"
                              >
                                <Settings className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveStudy(study.id)}
                                className="p-1 rounded text-zinc-400 hover:bg-red-500/15 hover:text-red-400"
                                title="Remove"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : (
          /* Mobile Portrait & Desktop Layout (Preserved) */
          <>
            {/* Mobile Pull Handle — only in partial sheet mode on dashboard */}
            {!isFullMode && (
              <div className="flex sm:hidden items-center justify-center pt-2 pb-1">
                <div className="h-1 w-10 rounded-full bg-gray-400 dark:bg-gray-600 opacity-60" />
              </div>
            )}

            {/* Header Bar */}
            <div className={`flex items-center justify-between px-3 sm:px-6 py-2.5 sm:py-3.5 border-b border-[var(--neu-rim-dark)] bg-gradient-to-b from-[var(--neu-surface-raised)] to-[var(--neu-surface)] shrink-0 ${
              isFullMode ? 'pt-safe sm:pt-3.5' : ''
            }`}>
              <div className="flex items-center gap-2 sm:gap-2.5">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-blue-500/20 neu-inset-sm text-blue-400">
                  <TrendingUp className="h-4 w-4" />
                </span>
                <h2 id="indicator-dialog-title" className="text-sm sm:text-base font-bold text-gray-100">Indicators &amp; Strategies</h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="tap-target flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--neu-rim-dark)] neu-btn text-gray-300 hover:text-gray-100 transition-colors"
                title="Close"
              >
                <X className="h-4 w-4 sm:h-5 sm:w-5" />
              </button>
            </div>

            {/* Search Input */}
            <div className="px-3 sm:px-6 py-2 sm:py-2.5 border-b border-[var(--neu-rim-dark)] shrink-0 bg-[var(--neu-bg)]">
              <div className="relative flex items-center">
                <Search className="absolute left-3 h-4 w-4 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search technicals, multi-indicator suites, or tags..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full rounded-xl border border-[var(--neu-rim-dark)] neu-inset-sm pl-9 pr-8 py-2 text-base sm:text-xs text-gray-100 placeholder:text-gray-400 outline-none focus:border-blue-500/50 transition-colors"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 text-gray-400 hover:text-gray-200"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* 1-Tap Mobile Tab Switcher — 4 Columns Fitted Without Scrolling */}
            <div className="grid grid-cols-4 gap-1 p-1.5 border-b border-[var(--neu-rim-dark)] bg-[var(--neu-surface)] shrink-0 md:hidden">
              {(
                [
                  { id: 'technicals', label: 'Technicals', shortLabel: 'Tech', icon: TrendingUp },
                  { id: 'suites', label: 'Suites', shortLabel: 'Suites', icon: Layers },
                  {
                    id: 'my-sets',
                    label: 'My Sets',
                    shortLabel: 'Sets',
                    icon: Bookmark,
                    count: userSets.length,
                  },
                  { id: 'active', label: 'Active', shortLabel: 'Active', icon: Settings, count: activeStudies.length },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const isCurrent = activeSection === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveSection(tab.id)}
                    className={`w-full min-w-0 flex items-center justify-center gap-1 sm:gap-1.5 px-1 py-1.5 sm:py-2 rounded-lg text-[11px] sm:text-xs font-semibold transition-all ${
                      isCurrent
                        ? 'neu-convex text-amber-400 font-bold border border-[var(--neu-rim-light)]'
                        : 'neu-btn text-gray-400 hover:text-gray-100'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate hidden min-[370px]:inline">{tab.label}</span>
                    <span className="truncate min-[370px]:hidden">{tab.shortLabel}</span>
                    {'count' in tab && tab.count !== undefined && tab.count > 0 && (
                      <span
                        className={`shrink-0 rounded-full px-1.5 py-0 text-[9px] font-bold leading-tight ${
                          isCurrent
                            ? 'bg-amber-400/20 text-amber-300'
                            : 'bg-surface-3 text-gray-300'
                        }`}
                      >
                        {tab.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Content Area */}
            <div className="flex flex-1 overflow-hidden">
              {/* Desktop Left Sidebar */}
              <aside className="w-52 border-r border-hairline bg-surface-1 p-2 hidden md:flex flex-col gap-1 shrink-0">
                <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-gray-500">
                  SCRIPTS &amp; TEMPLATES
                </div>

                <button
                  type="button"
                  onClick={() => setActiveSection('technicals')}
                  className={`flex items-center justify-between rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                    activeSection === 'technicals'
                      ? 'bg-blue-500/10 font-bold text-blue-600 dark:text-blue-400'
                      : 'text-gray-400 hover:bg-surface-2 hover:text-gray-100'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <TrendingUp className="h-4 w-4" />
                    <span>Technicals</span>
                  </div>
                  <span className="text-[10px] text-gray-500 font-mono">
                    {CURATED_INDICATOR_PRESETS.length}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveSection('suites')}
                  className={`flex items-center justify-between rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                    activeSection === 'suites'
                      ? 'bg-blue-500/10 font-bold text-blue-600 dark:text-blue-400'
                      : 'text-gray-400 hover:bg-surface-2 hover:text-gray-100'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Layers className="h-4 w-4" />
                    <span>Suites &amp; Setups</span>
                  </div>
                  <span className="rounded bg-blue-500/15 px-1.5 py-0.2 text-[10px] font-bold text-blue-600 dark:text-blue-400">
                    PRO
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveSection('my-sets')}
                  className={`flex items-center justify-between rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                    activeSection === 'my-sets'
                      ? 'bg-blue-500/10 font-bold text-blue-600 dark:text-blue-400'
                      : 'text-gray-400 hover:bg-surface-2 hover:text-gray-100'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Bookmark className="h-4 w-4" />
                    <span>My Sets</span>
                  </div>
                  <span className="text-[10px] text-gray-500 font-mono">
                    {userSets.length}
                  </span>
                </button>

                <div className="my-2 border-t border-hairline" />

                <button
                  type="button"
                  onClick={() => setActiveSection('active')}
                  className={`flex items-center justify-between rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                    activeSection === 'active'
                      ? 'bg-blue-500/10 font-bold text-blue-600 dark:text-blue-400'
                      : 'text-gray-400 hover:bg-surface-2 hover:text-gray-100'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Settings className="h-4 w-4" />
                    <span>Active on Chart</span>
                  </div>
                  {activeStudies.length > 0 && (
                    <span className="rounded-full bg-blue-600 px-1.5 py-0.2 text-[10px] font-bold text-white">
                      {activeStudies.length}
                    </span>
                  )}
                </button>
              </aside>

              {/* Main Content Area */}
              <main className="flex-1 overflow-y-auto bg-surface-1">

                {/* TECHNICALS OR SUITES VIEW */}
                {(activeSection === 'technicals' || activeSection === 'suites') && (
                  <div className="p-3 sm:p-5 flex flex-col h-full">

                    {/* Secondary Type Filter Pills */}
                    {activeSection === 'technicals' && (
                      <div className="flex items-center gap-1.5 pb-3">
                        {(['All', 'Indicators', 'Suites'] as TypeFilter[]).map((filter) => (
                          <button
                            key={filter}
                            type="button"
                            onClick={() => setTypeFilter(filter)}
                            className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                              typeFilter === filter
                                ? 'bg-blue-600 text-white'
                                : 'bg-surface-2 text-gray-400 hover:bg-surface-3 hover:text-gray-100'
                            }`}
                          >
                            {filter}
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Table Header */}
                    <div className="flex items-center justify-between px-3 pb-2 text-[11px] font-bold uppercase tracking-wider text-gray-500 border-b border-hairline">
                      <div>SCRIPT NAME</div>
                      <div className="hidden sm:flex items-center gap-2">
                        <label className="flex items-center gap-1.5 text-gray-400 normal-case cursor-pointer hover:text-gray-200 transition-colors">
                          <input
                            type="checkbox"
                            checked={replaceExisting}
                            onChange={(e) => setReplaceExisting(e.target.checked)}
                            className="rounded border-hairline bg-surface-2 accent-blue-600 w-3 h-3"
                          />
                          <span>Replace existing</span>
                        </label>
                      </div>
                      <div className="hidden sm:block text-right w-32">CATEGORY / TYPE</div>
                      <div className="sm:hidden text-right">ACTIONS</div>
                    </div>

                    {/* Table Rows */}
                    <div className="divide-y divide-hairline overflow-y-auto mt-1">
                      {filteredPresets.length === 0 ? (
                        <div className="py-16 text-center text-gray-500 text-xs">
                          No indicators found matching &quot;{searchQuery}&quot;
                        </div>
                      ) : (
                        filteredPresets.map((preset) => {
                          const isApplied = appliedPresetId === preset.id;
                          const isBookmarked = bookmarkedPresetId === preset.id;
                          return (
                            <div
                              key={preset.id}
                              onClick={() => handleApplyPreset(preset)}
                              className={`group flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg transition-colors cursor-pointer ${
                                isApplied
                                  ? 'bg-blue-500/10 text-blue-600 dark:text-blue-400'
                                  : 'hover:bg-surface-2 active:bg-surface-3'
                              }`}
                            >
                              {/* Script Name and Badges */}
                              <div className="flex-1 min-w-0 pr-1">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span className="text-xs sm:text-sm font-medium text-gray-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 truncate">
                                    {preset.name}
                                  </span>
                                  {preset.badge && (
                                    <span className="shrink-0 rounded bg-blue-500/10 px-1.5 py-0.2 text-[9px] font-bold text-blue-600 dark:text-blue-400 border border-blue-500/20">
                                      {preset.badge}
                                    </span>
                                  )}
                                </div>
                                {/* Mobile-only secondary detail */}
                                <span className="text-[11px] text-gray-400 truncate block sm:hidden mt-0.5">
                                  {preset.category}
                                  {preset.studies.length > 1 && ` • ${preset.studies.length} indicators`}
                                </span>
                              </div>

                              {/* Category / Type & Action */}
                              <div className="shrink-0 flex items-center justify-end gap-1.5 sm:gap-2">
                                <span className="text-xs font-medium text-gray-400 truncate hidden sm:inline">
                                  {preset.category} • {preset.type ?? 'Suite'}
                                </span>

                                {/* Bookmark / Save to My Sets Button */}
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleBookmarkPreset(preset);
                                  }}
                                  title={session?.user ? 'Save preset to My Sets' : 'Sign in to save preset'}
                                  className={`flex items-center justify-center rounded p-1.5 transition-colors ${
                                    isBookmarked
                                      ? 'text-emerald-500 bg-emerald-500/10'
                                      : 'text-gray-400 hover:text-blue-500 hover:bg-surface-3'
                                  }`}
                                >
                                  {isBookmarked ? (
                                    <Check className="h-3.5 w-3.5" />
                                  ) : (
                                    <Bookmark className="h-3.5 w-3.5" />
                                  )}
                                </button>

                                {isApplied ? (
                                  <span className="flex items-center gap-1 rounded bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white shadow-sm">
                                    <Check className="h-3 w-3" />
                                    <span>Added</span>
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleApplyPreset(preset);
                                    }}
                                    className="flex items-center gap-1 rounded border border-blue-600 text-blue-600 dark:border-blue-500 dark:text-blue-400 hover:bg-blue-600 hover:text-white dark:hover:bg-blue-600 dark:hover:text-white px-2.5 py-1 text-[11px] font-semibold transition-all shadow-sm active:scale-95"
                                  >
                                    <Plus className="h-3 w-3" />
                                    <span>Add</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>

                  </div>
                )}

                {/* MY SETS VIEW */}
                {activeSection === 'my-sets' && (
                  <div className="p-2.5 sm:p-4 space-y-2.5 sm:space-y-3">
                    {/* Compact Save Setup Form */}
                    <form
                      onSubmit={handleSaveUserSet}
                      className="rounded-lg border border-hairline bg-surface-2 p-1.5"
                    >
                      <div className="flex items-center gap-1.5">
                        <Bookmark className="h-3.5 w-3.5 text-blue-400 ml-1 shrink-0" />
                        <input
                          type="text"
                          placeholder="Save chart indicators as template..."
                          value={newSetName}
                          onChange={(e) => setNewSetName(e.target.value)}
                          className="flex-1 min-w-0 h-7 sm:h-8 rounded-md border border-hairline bg-surface-1 px-2.5 text-[11px] sm:text-xs text-gray-100 placeholder:text-zinc-500 outline-none focus:border-blue-500"
                        />
                        <button
                          type="submit"
                          disabled={!newSetName.trim() || isSaving}
                          className="h-7 sm:h-8 px-3 rounded-md bg-blue-600 text-[11px] sm:text-xs font-semibold text-white transition hover:bg-blue-500 disabled:opacity-50 flex items-center justify-center gap-1 shrink-0 active:scale-95 shadow-xs"
                        >
                          {isSaving ? (
                            <Loader2 className="h-3 w-3 sm:h-3.5 sm:w-3.5 animate-spin" />
                          ) : saveSuccess ? (
                            <>
                              <Check className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-white" />
                              <span>Saved!</span>
                            </>
                          ) : (
                            'Save'
                          )}
                        </button>
                      </div>
                      {saveError && (
                        <div className="mt-1 text-[10px] text-red-400 font-medium px-1">
                          {saveError}
                        </div>
                      )}
                    </form>

                    {/* Saved Sets List */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-zinc-500 px-0.5">
                        <span>SAVED TEMPLATES ({userSets.length})</span>
                        {isLoadingSets && (
                          <span className="flex items-center gap-1 text-[10px] text-zinc-400 font-normal">
                            <Loader2 className="h-3 w-3 animate-spin" /> Syncing...
                          </span>
                        )}
                      </div>

                      {userSets.length === 0 ? (
                        <div className="py-6 text-center text-zinc-500 text-xs rounded-lg border border-dashed border-hairline">
                          No saved sets yet.
                        </div>
                      ) : (
                        userSets.map((set) => (
                          <div
                            key={set.id}
                            className="flex items-center justify-between rounded-lg border border-hairline bg-surface-1 px-2.5 py-1.5 sm:py-2 transition hover:bg-surface-2"
                          >
                            <div className="min-w-0 flex-1 pr-2">
                              <div className="flex items-center gap-1.5">
                                <span className="truncate text-xs font-semibold text-gray-100">
                                  {set.name}
                                </span>
                                {set.studyCount !== undefined && set.studyCount > 0 && (
                                  <span className="rounded bg-surface-2 px-1.5 py-0.2 text-[9px] font-medium text-zinc-400 border border-hairline shrink-0">
                                    {set.studyCount}
                                  </span>
                                )}
                              </div>
                              {set.studyNames && set.studyNames.length > 0 && (
                                <span className="text-[11px] text-zinc-400 truncate block mt-0.5">
                                  {set.studyNames.join(', ')}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleApplyUserSet(set)}
                                className="rounded bg-blue-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-500 transition active:scale-95 shadow-xs"
                              >
                                Apply
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteUserSet(set.id)}
                                className="rounded p-1 text-zinc-400 hover:bg-red-500/15 hover:text-red-400 transition"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}

                {/* ACTIVE STUDIES VIEW */}
                {activeSection === 'active' && (
                  <div className="p-3 sm:p-6 space-y-4">
                    <div className="flex items-center justify-between border-b border-hairline pb-2">
                      <span className="text-xs font-semibold text-gray-400">
                        {activeStudies.length} {activeStudies.length === 1 ? 'Indicator' : 'Indicators'} Active on Chart
                      </span>
                      {activeStudies.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            if (!chart) return;
                            IndicatorManager.removeAllStudies(chart);
                            refreshActiveStudies();
                          }}
                          className="text-xs font-semibold text-red-500 hover:underline"
                        >
                          Clear All
                        </button>
                      )}
                    </div>

                    {activeStudies.length === 0 ? (
                      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-hairline p-8 sm:p-10 text-center">
                        <Settings className="h-6 w-6 text-gray-500 opacity-40 mb-2" />
                        <span className="text-xs font-semibold text-gray-100">
                          No active indicators on chart
                        </span>
                        <span className="text-[11px] text-gray-500 mt-1">
                          Pick an indicator from Technicals to plot it on the chart.
                        </span>
                      </div>
                    ) : (
                      <div className="divide-y divide-hairline rounded-xl border border-hairline bg-surface-1">
                        {activeStudies.map((study) => (
                          <div
                            key={String(study.id)}
                            className="flex items-center justify-between px-3.5 sm:px-4 py-2.5 sm:py-3 hover:bg-surface-2 transition-colors"
                          >
                            <span className="text-xs sm:text-sm font-medium text-gray-100 truncate pr-2">
                              {study.name}
                            </span>
                            <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                              {/* Visibility Eye */}
                              <button
                                type="button"
                                onClick={() => handleToggleVisibility(study.id)}
                                className={`rounded-lg p-1.5 transition ${
                                  study.isVisible
                                    ? 'text-blue-600 dark:text-blue-400 hover:bg-blue-500/10'
                                    : 'text-gray-400 hover:bg-surface-3'
                                }`}
                                title={study.isVisible ? 'Hide indicator' : 'Show indicator'}
                              >
                                {study.isVisible ? (
                                  <Eye className="h-4 w-4" />
                                ) : (
                                  <EyeOff className="h-4 w-4" />
                                )}
                              </button>

                              {/* TradingView Native Settings Gear */}
                              <button
                                type="button"
                                onClick={() => handleOpenSettings(study.id)}
                                className="rounded-lg p-1.5 text-gray-400 hover:bg-surface-3 hover:text-gray-100"
                                title="Open Settings (inputs, colors, visibility)"
                              >
                                <Settings className="h-4 w-4" />
                              </button>

                              {/* Remove */}
                              <button
                                type="button"
                                onClick={() => handleRemoveStudy(study.id)}
                                className="rounded-lg p-1.5 text-gray-400 hover:bg-red-500/15 hover:text-red-500"
                                title="Remove indicator"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

              </main>
            </div>
          </>
        )}</div>
    </div>
  );
}
