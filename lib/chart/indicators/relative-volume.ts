import type {
  CustomIndicator,
  StudyInputType,
  StudyMetaInfo,
  StudyPlotDisplayMode,
  StudyPlotType,
} from '@/public/charting_library/charting_library';

export const RELATIVE_VOLUME_STUDY = 'WOWS Relative Volume';

const DEFAULT_LOOKBACK = 20;

export async function getCustomIndicators(): Promise<CustomIndicator[]> {
  return [{
    name: RELATIVE_VOLUME_STUDY,
    metainfo: {
      _metainfoVersion: 53,
      id: 'WOWS Relative Volume@tv-basicstudies-1' as StudyMetaInfo['id'],
      description: RELATIVE_VOLUME_STUDY,
      shortDescription: 'Relative Volume',
      isCustomIndicator: true,
      is_price_study: true,
      linkedToSeries: false,
      // Use the band directly above the built-in Volume overlay.
      overlayScaleMargins: { top: 0.60, bottom: 0.25 },
      format: { type: 'price', precision: 2 },
      inputs: [{
        id: 'lookback',
        name: 'Lookback bars',
        type: 'integer' as StudyInputType.Integer,
        defval: DEFAULT_LOOKBACK,
        min: 2,
        max: 200,
      }],
      plots: [{ id: 'relativeVolume', type: 'line' as StudyPlotType.Line }],
      styles: {
        relativeVolume: { title: 'Relative volume', histogramBase: 0 },
      },
      defaults: {
        inputs: { lookback: DEFAULT_LOOKBACK },
        styles: {
          relativeVolume: {
            plottype: 5, // Columns
            linestyle: 0,
            linewidth: 1,
            color: '#6979D9',
            transparency: 48,
            display: 11 as StudyPlotDisplayMode, // Pane, data window, and status line
            trackPrice: false,
            visible: true,
          },
        },
      },
    },
    // TradingView runs the constructor in the chart worker. Keep the calculation
    // self-contained so it also works after the app bundle is minified.
    constructor: function () {
      this.init = (context, input) => {
        context.setMinimumAdditionalDepth(input<number>(0) + 1);
      };
      this.main = (context, input) => {
        const length = input<number>(0);
        const current = context.symbol.volume;
        const volume = context.new_var(current);
        // The first lookup establishes the series depth. Skip index zero,
        // which contains the bar we're measuring.
        let total = 0;
        for (let index = length; index >= 1; index--) {
          total += volume.get(index);
        }
        return [Number.isFinite(current) && Number.isFinite(total) && total > 0
          ? current / (total / length)
          : NaN];
      };
    },
  }];
}
