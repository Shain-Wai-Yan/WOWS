'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import styles from './IndicatorModal.module.css';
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
}: IndicatorModalProps) {
  const pathname = usePathname() || '/charts';
  const router = useRouter();
  const { data: session } = authClient.useSession();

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
  const searchRef = useRef<HTMLInputElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const restoreFocusRef = useRef(true);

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
    restoreFocusRef.current = false;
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
  const query = searchQuery.trim().toLowerCase();
  const visibleSets = userSets.filter((set) => `${set.name} ${set.studyNames?.join(' ') ?? ''}`.toLowerCase().includes(query));
  const visibleStudies = activeStudies.filter((study) => study.name.toLowerCase().includes(query));
  const sections = [
    { id: 'technicals', label: 'Technicals', icon: TrendingUp, count: CURATED_INDICATOR_PRESETS.length },
    { id: 'suites', label: 'Suites & setups', icon: Layers },
    { id: 'my-sets', label: 'My sets', icon: Bookmark, count: userSets.length },
    { id: 'active', label: 'Active on chart', icon: Settings, count: activeStudies.length },
  ] as const;

  return <Dialog open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
    <DialogContent className={styles.dialog} showCloseButton={false} overlayClassName="z-[100] bg-black/30 backdrop-blur-[2px] dark:bg-black/50"
      onOpenAutoFocus={(event) => {
        event.preventDefault();
        restoreFocusRef.current = true;
        previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        searchRef.current?.focus();
      }}
      onCloseAutoFocus={(event) => { event.preventDefault(); if (restoreFocusRef.current) previousFocusRef.current?.focus(); }}>
      <header className={styles.header}>
        <div><DialogTitle className={styles.title}><Layers className="h-5 w-5 text-blue-500" />Indicators & strategies</DialogTitle><DialogDescription className={styles.subtitle}>Add studies to the active chart, combine a setup, or manage your saved sets.</DialogDescription></div>
        <button type="button" className={styles.iconButton} onClick={onClose} aria-label="Close indicators"><X className="h-5 w-5" /></button>
      </header>
      <div className={styles.search}>
        <Search className="h-4 w-4 shrink-0 text-text-muted" />
        <input ref={searchRef} type="search" placeholder="Search indicators, suites, or tags…" aria-label="Search indicators" value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} />
        {searchQuery && <button type="button" className={styles.iconButton} onClick={() => { setSearchQuery(''); searchRef.current?.focus(); }} aria-label="Clear indicator search"><X className="h-4 w-4" /></button>}
      </div>
      <div className={styles.body}>
        <nav className={styles.navigation} aria-label="Indicator sections">
          {sections.map((section) => <button type="button" key={section.id} aria-pressed={activeSection === section.id} onClick={() => setActiveSection(section.id)}>
            <section.icon className="h-4 w-4 shrink-0" /><span>{section.label}</span>{'count' in section && <span className={styles.count}>{section.count}</span>}
          </button>)}
        </nav>
        <main className={styles.content} aria-label={sections.find((section) => section.id === activeSection)?.label}>
          {(!widget || !chart) && <p role="status" className={styles.notice}>The chart is still loading. You can browse while it gets ready.</p>}
          {(activeSection === 'technicals' || activeSection === 'suites') && <>
            <div className={styles.filters}>
              {activeSection === 'technicals' && <div className={styles.pills} role="group" aria-label="Indicator type">{(['All', 'Indicators', 'Suites'] as TypeFilter[]).map((filter) => <button type="button" key={filter} aria-pressed={typeFilter === filter} onClick={() => setTypeFilter(filter)}>{filter}</button>)}</div>}
              <label className={styles.replace}><input type="checkbox" checked={replaceExisting} onChange={(event) => setReplaceExisting(event.target.checked)} />Replace existing</label>
            </div>
            <div className={styles.list}>
              {filteredPresets.length === 0 && <p className={styles.empty}>No indicators match “{searchQuery}”. Try a name, category, or tag.</p>}
              {filteredPresets.map((preset) => <article className={styles.row} key={preset.id}>
                <div className={styles.details}><div className={styles.name}>{preset.name}{preset.badge && <span className={styles.badge}>{preset.badge}</span>}</div><div className={styles.meta}>{preset.category} · {preset.type ?? 'Suite'}{preset.studies.length > 1 ? ` · ${preset.studies.length} indicators` : ''}</div><p className={styles.description}>{preset.description}</p></div>
                <div className={styles.actions}>
                  <button type="button" className={styles.iconButton} aria-label={`Save ${preset.name} to My sets`} title={session?.user ? 'Save to My sets' : 'Sign in to save this preset'} onClick={() => void handleBookmarkPreset(preset)}>{bookmarkedPresetId === preset.id ? <Check className="h-4 w-4 text-positive" /> : <Bookmark className="h-4 w-4" />}</button>
                  <button type="button" className={styles.primary} disabled={!widget || !chart} aria-label={`Add ${preset.name}`} onClick={() => void handleApplyPreset(preset)}>{appliedPresetId === preset.id ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}{appliedPresetId === preset.id ? 'Added' : 'Add'}</button>
                </div>
              </article>)}
            </div>
          </>}
          {activeSection === 'my-sets' && <div className={styles.savedSets}>
            <form className={styles.saveForm} onSubmit={handleSaveUserSet}>
              <label htmlFor="indicator-set-name">Save the active chart’s indicators</label>
              <div><input id="indicator-set-name" value={newSetName} onChange={(event) => setNewSetName(event.target.value)} placeholder="Name this set…" /><button type="submit" className={styles.primary} disabled={!chart || !newSetName.trim() || isSaving}>{isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : saveSuccess ? <Check className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}{isSaving ? 'Saving' : saveSuccess ? 'Saved' : 'Save'}</button></div>
              {saveError && <p role="alert" className="text-xs text-red-500">{saveError}</p>}
            </form>
            {isLoadingSets && <p role="status" className={styles.meta}>Syncing saved sets…</p>}
            {!isLoadingSets && visibleSets.length === 0 && <p className={styles.empty}>{query ? 'No saved sets match your search.' : 'No saved sets yet. Save the active chart’s indicators or bookmark a preset.'}</p>}
            {visibleSets.map((set) => <article className={styles.row} key={set.id}><div className={styles.details}><div className={styles.name}>{set.name}</div><p className={styles.meta}>{set.studyNames?.join(', ') || `${set.studyCount ?? 0} indicators`}</p></div><div className={styles.actions}><button type="button" className={styles.primary} disabled={!chart} aria-label={`Apply ${set.name}`} onClick={() => void handleApplyUserSet(set)}>Apply</button><button type="button" className={styles.iconButton} aria-label={`Delete ${set.name}`} onClick={() => void handleDeleteUserSet(set.id)}><Trash2 className="h-4 w-4" /></button></div></article>)}
          </div>}
          {activeSection === 'active' && <>
            <div className={styles.filters}><span className={styles.meta}>{activeStudies.length} {activeStudies.length === 1 ? 'indicator' : 'indicators'} on this chart</span>{activeStudies.length > 0 && <button type="button" className={styles.textButton} onClick={() => { if (chart) { IndicatorManager.removeAllStudies(chart); refreshActiveStudies(); } }}>Clear all</button>}</div>
            {visibleStudies.length === 0 && <p className={styles.empty}>{query ? 'No active indicators match your search.' : 'No active indicators. Choose a study from Technicals to add it to this chart.'}</p>}
            {visibleStudies.map((study) => <article className={styles.row} key={String(study.id)}><div className={styles.details}><div className={styles.name}>{study.name}</div><span className={styles.meta}>{study.isVisible ? 'Visible on chart' : 'Hidden on chart'}</span></div><div className={styles.actions}>
              <button type="button" className={styles.iconButton} aria-label={`${study.isVisible ? 'Hide' : 'Show'} ${study.name}`} onClick={() => handleToggleVisibility(study.id)}>{study.isVisible ? <Eye className="h-4 w-4 text-blue-500" /> : <EyeOff className="h-4 w-4" />}</button>
              <button type="button" className={styles.iconButton} aria-label={`Settings for ${study.name}`} onClick={() => handleOpenSettings(study.id)}><Settings className="h-4 w-4" /></button>
              <button type="button" className={styles.iconButton} aria-label={`Remove ${study.name}`} onClick={() => handleRemoveStudy(study.id)}><Trash2 className="h-4 w-4" /></button>
            </div></article>)}
          </>}
        </main>
      </div>
    </DialogContent>
  </Dialog>;
}
