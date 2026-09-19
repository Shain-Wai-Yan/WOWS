import type { EntityId, StudyInputValue } from '@/public/charting_library/charting_library';

export interface IndicatorStudyConfig {
  name: string;
  forceOverlay?: boolean;
  lock?: boolean;
  /** Human-friendly names (e.g. { length: 20 }) resolved via widget.getStudyInputs() */
  inputs?: Record<string, StudyInputValue>;
  /** Explicit internal TradingView IDs (e.g. { in_0: 12, in_1: 26 }) passed directly */
  rawInputs?: Record<string, StudyInputValue>;
  overrides?: Record<string, string | number | boolean>;
}

export type IndicatorCategory =
  | 'Popular'
  | 'Trend'
  | 'Momentum'
  | 'Volatility'
  | 'Volume'
  | 'Oscillator'
  | 'Levels';

export interface IndicatorPreset {
  id: string;
  name: string;
  category: IndicatorCategory;
  description: string;
  badge?: string;
  tags?: string[];
  author?: string;
  type?: 'Indicator' | 'Suite' | 'Setup' | 'Strategy';
  studies: IndicatorStudyConfig[];
}

export interface ActiveStudyInfo {
  id: EntityId;
  name: string;
  isVisible: boolean;
}

export interface UserIndicatorSet {
  id: string;
  name: string;
  createdAt: number;
  studyCount?: number;
  studyNames?: string[];
  templateData: Record<string, unknown>; // Output from chart.createStudyTemplate()
}
