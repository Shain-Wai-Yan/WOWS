import type {
  IChartingLibraryWidget,
  IChartWidgetApi,
  EntityId,
  StudyInputValue,
  StudyInputInformation,
} from '@/public/charting_library/charting_library';
import type {
  ActiveStudyInfo,
  IndicatorPreset,
  IndicatorStudyConfig,
  UserIndicatorSet,
} from './indicator-types';

const USER_SETS_STORAGE_KEY = 'wows:user_indicator_sets';

export class IndicatorManager {
  /**
   * Translates friendly input names (e.g. 'length', 'source') into TradingView's
   * internal parameter IDs using widget.getStudyInputs().
   */
  public static resolveInputs(
    widget: IChartingLibraryWidget,
    studyName: string,
    friendlyInputs?: Record<string, StudyInputValue>,
    rawInputs?: Record<string, StudyInputValue>
  ): Record<string, StudyInputValue> {
    const finalInputs: Record<string, StudyInputValue> = { ...(rawInputs || {}) };
    if (!friendlyInputs || Object.keys(friendlyInputs).length === 0) return finalInputs;

    let inputsInfo: StudyInputInformation[] = [];
    try {
      inputsInfo = widget.getStudyInputs(studyName) || [];
    } catch (e) {
      console.warn(`[IndicatorManager] Failed to inspect inputs for "${studyName}":`, e);
    }

    for (const [key, value] of Object.entries(friendlyInputs)) {
      const match = inputsInfo.find(
        (info) =>
          info.name.toLowerCase() === key.toLowerCase() ||
          info.localizedName.toLowerCase() === key.toLowerCase() ||
          info.id === key
      );

      if (match) {
        finalInputs[match.id] = value;
      } else {
        console.warn(
          `[IndicatorManager] Unrecognized input "${key}" for "${studyName}". Available:`,
          inputsInfo.map((i) => `${i.name} (${i.id})`)
        );
      }
    }

    return finalInputs;
  }

  /**
   * Adds an individual study safely with resolved inputs and styling overrides.
   */
  public static async addStudy(
    widget: IChartingLibraryWidget,
    chart: IChartWidgetApi,
    studyConfig: IndicatorStudyConfig
  ): Promise<EntityId | null> {
    if (!chart || !studyConfig?.name) return null;

    let inputs: Record<string, StudyInputValue> = {};
    try {
      inputs = this.resolveInputs(
        widget,
        studyConfig.name,
        studyConfig.inputs,
        studyConfig.rawInputs
      );
    } catch {
      inputs = { ...(studyConfig.rawInputs || {}) };
    }

    try {
      return await chart.createStudy(
        studyConfig.name,
        studyConfig.forceOverlay ?? false,
        studyConfig.lock ?? false,
        inputs,
        studyConfig.overrides
      );
    } catch (err: unknown) {
      // If metadata is still loading in TradingView's internal worker, retry once after a brief delay
      const msg = String(err instanceof Error ? err.message : err || '');
      if (msg.includes('slice') || msg.includes('undefined') || msg.includes('metainfo')) {
        await new Promise((r) => setTimeout(r, 250));
        try {
          return await chart.createStudy(
            studyConfig.name,
            studyConfig.forceOverlay ?? false,
            studyConfig.lock ?? false,
            inputs,
            studyConfig.overrides
          );
        } catch (retryErr) {
          console.warn(`[IndicatorManager] Retry adding study "${studyConfig.name}" failed:`, retryErr);
          return null;
        }
      }
      console.warn(`[IndicatorManager] Failed to add study "${studyConfig.name}":`, err);
      return null;
    }
  }

  /**
   * Applies an entire preset (e.g. MA 20 / 50 / 200).
   */
  public static async applyPreset(
    widget: IChartingLibraryWidget,
    chart: IChartWidgetApi,
    preset: IndicatorPreset,
    clearExisting = false
  ): Promise<{ added: number; failed: number }> {
    if (!preset?.studies || !Array.isArray(preset.studies)) return { added: 0, failed: 0 };
    if (clearExisting) {
      this.removeAllStudies(chart);
    }
    let added = 0;
    let failed = 0;
    for (const study of preset.studies) {
      try {
        const id = await this.addStudy(widget, chart, study);
        if (id === null) failed += 1;
        else added += 1;
      } catch (err) {
        failed += 1;
        console.warn(`[IndicatorManager] Failed adding study in preset "${preset.name}":`, err);
      }
    }
    return { added, failed };
  }

  /**
   * Removes all studies from the chart.
   */
  public static removeAllStudies(chart: IChartWidgetApi): void {
    const studies = chart.getAllStudies();
    for (const s of studies) {
      try {
        chart.removeEntity(s.id);
      } catch {
        /* silent */
      }
    }
  }

  /**
   * Removes a single study by its entity ID.
   */
  public static removeStudy(chart: IChartWidgetApi, id: EntityId): void {
    try {
      chart.removeEntity(id);
    } catch {
      /* silent */
    }
  }

  /**
   * Returns list of currently active studies on the chart with their visibility state.
   */
  public static getActiveStudies(chart: IChartWidgetApi): ActiveStudyInfo[] {
    try {
      const rawStudies = chart.getAllStudies();
      return rawStudies.map((s) => {
        let isVisible = true;
        try {
          const studyApi = chart.getStudyById(s.id);
          if (studyApi && typeof studyApi.isVisible === 'function') {
            isVisible = studyApi.isVisible();
          }
        } catch {
          /* default to visible if check fails */
        }
        return {
          id: s.id,
          name: s.name,
          isVisible,
        };
      });
    } catch {
      return [];
    }
  }

  /**
   * Toggles the visibility of a study on the chart.
   */
  public static toggleStudyVisibility(chart: IChartWidgetApi, id: EntityId): boolean {
    try {
      const studyApi = chart.getStudyById(id);
      if (studyApi && typeof studyApi.isVisible === 'function' && typeof studyApi.setVisible === 'function') {
        const next = !studyApi.isVisible();
        studyApi.setVisible(next);
        return next;
      }
    } catch {
      /* silent */
    }
    return true;
  }

  /**
   * Summarizes the studies currently active on the chart.
   */
  public static getStudySummary(chart: IChartWidgetApi): { count: number; names: string[] } {
    try {
      const rawStudies = chart.getAllStudies();
      const names = rawStudies.map((s) => s.name).filter(Boolean);
      return {
        count: rawStudies.length,
        names,
      };
    } catch {
      return { count: 0, names: [] };
    }
  }

  /**
   * Creates a serialized study template object directly from the chart.
   */
  public static createStudyTemplate(chart: IChartWidgetApi): Record<string, unknown> | null {
    try {
      return (chart.createStudyTemplate({
        saveSymbol: false,
        saveInterval: false,
      }) as Record<string, unknown>) || null;
    } catch (e) {
      console.error('[IndicatorManager] Failed to create study template:', e);
      return null;
    }
  }

  /**
   * Opens TradingView's native properties/settings dialog for a given study ID.
   */
  public static openSettings(chart: IChartWidgetApi, studyId: EntityId): void {
    try {
      chart.showPropertiesDialog(studyId);
    } catch (e) {
      console.warn('[IndicatorManager] Failed to open properties dialog:', e);
    }
  }

  /**
   * Saves the current chart indicators as a custom user set (study template) in localStorage.
   */
  public static saveCurrentAsUserSet(chart: IChartWidgetApi, name: string): UserIndicatorSet {
    const templateData = (chart.createStudyTemplate({
      saveSymbol: false,
      saveInterval: false,
    }) as Record<string, unknown>) || {};

    const newSet: UserIndicatorSet = {
      id: `set_${Date.now()}`,
      name: name.trim() || 'Custom Setup',
      createdAt: Date.now(),
      templateData,
    };

    const sets = this.getUserSets();
    sets.unshift(newSet);
    try {
      localStorage.setItem(USER_SETS_STORAGE_KEY, JSON.stringify(sets));
    } catch {
      /* storage quota / private browsing */
    }

    return newSet;
  }

  public static getUserSets(): UserIndicatorSet[] {
    if (typeof window === 'undefined') return [];
    try {
      const raw = localStorage.getItem(USER_SETS_STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  public static async applyUserSet(
    chart: IChartWidgetApi,
    set: UserIndicatorSet,
    widget?: IChartingLibraryWidget | null
  ): Promise<void> {
    const data = set.templateData as {
      isPresetDerived?: boolean;
      studies?: IndicatorStudyConfig[];
    } | undefined;
    // Only curated bookmarks use our friendly study schema. Native templates
    // can also contain a `studies` array, but must go through TradingView's own
    // applyStudyTemplate API or their inputs/styles are misinterpreted.
    if (data?.isPresetDerived === true && Array.isArray(data.studies) && widget) {
      this.removeAllStudies(chart);
      for (const study of data.studies) {
        try {
          await this.addStudy(widget, chart, study);
        } catch (err: unknown) {
          console.warn(`[IndicatorManager] Failed adding study in custom set "${set.name}":`, err);
        }
      }
    } else if (data) {
      try {
        chart.applyStudyTemplate(data);
      } catch (e: unknown) {
        console.warn('[IndicatorManager] Failed to apply study template:', e);
      }
    }
  }

  public static deleteUserSet(id: string): void {
    const sets = this.getUserSets().filter((s) => s.id !== id);
    try {
      localStorage.setItem(USER_SETS_STORAGE_KEY, JSON.stringify(sets));
    } catch {
      /* silent */
    }
  }
}
