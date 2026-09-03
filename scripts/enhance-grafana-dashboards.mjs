/**
 * WOWS Grafana Dashboard Visual Design Language Overhaul
 *
 * Design principles (based on Bloomberg Terminal / professional trading CTA dashboards):
 *
 * COLOR SYSTEM
 * ─────────────
 * Product/business signals: purple (#9966FF → Grafana "purple")
 * Healthy / positive:       #3FC16A (bright green, high contrast)
 * Warning / degrading:      #F2994A (amber, not yellow — easier on the eye)
 * Critical / down:          #FF5C57 (vivid red, unmissable)
 * Neutral / not configured: #6B7280 (muted gray)
 * 
 * STAT PANELS
 * ───────────
 * All product/count stats use colorMode:"value" with a sparkline (graphMode:"area").
 * Health booleans use colorMode:"background" for instant at-a-glance RED/GREEN.
 * Backup age and freshness also use colorMode:"background" — they are SLO panels.
 * 
 * TABLE PANELS
 * ────────────
 * Service/Worker Health tables use color-background cells, md cell height for legibility.
 * Provider confidence uses color-background with proper mapping.
 *
 * TIMESERIES
 * ──────────
 * Smooth interpolation, 2px line, opacity gradient fills (12%), multi-sort tooltips.
 * Legend shown as table with last/max/mean calcs for analyst panels, list for simple ones.
 *
 * BAR GAUGE
 * ─────────
 * Gradient mode, horizontal, with proper green → amber → red thresholds at 70/90%.
 *
 * STATE TIMELINE
 * ──────────────
 * Value labels hidden (color tells the story). rowHeight 0.9 for denser packing.
 */

import fs from 'node:fs/promises';
import path from 'node:path';

const DIR = path.join(process.cwd(), 'observability', 'grafana', 'dashboards');

// ── Shared colour tokens ───────────────────────────────────────────────────────
const C = {
  purple:  'rgb(153, 102, 255)',
  green:   '#3FC16A',
  amber:   '#F2994A',
  red:     '#FF5C57',
  gray:    '#6B7280',
  blue:    '#58a9f7',
  teal:    '#30D5C8',
};

// ── Shared field-config helpers ────────────────────────────────────────────────
const PRODUCT_COLOR = { mode: 'fixed', fixedColor: C.purple };
const HEALTH_THRESHOLDS = {
  mode: 'absolute',
  steps: [
    { color: C.red   },
    { color: C.amber,  value: 0   },
    { color: C.green,  value: 1   },
  ],
};
const CAPACITY_THRESHOLDS = {
  mode: 'absolute',
  steps: [
    { color: C.green },
    { color: C.amber, value: 0.7  },
    { color: C.red,   value: 0.9  },
  ],
};
const BACKUP_THRESHOLDS = {
  mode: 'absolute',
  steps: [
    { color: C.green  },
    { color: C.amber,  value: 86400   },
    { color: C.red,    value: 129600  },
  ],
};
const FRESHNESS_THRESHOLDS = {
  mode: 'absolute',
  steps: [
    { color: C.green  },
    { color: C.amber,  value: 300 },
    { color: C.red,    value: 900 },
  ],
};

const HEALTH_MAPPINGS = [
  {
    type: 'value',
    options: {
      '-2': { text: 'Not configured', color: C.gray  },
      '-1': { text: 'Unavailable',    color: C.gray  },
       '0': { text: 'Down',           color: C.red   },
       '1': { text: 'Healthy',        color: C.green },
    },
  },
];
const CONF_MAPPINGS = [
  {
    type: 'value',
    options: {
      reported:    { text: 'REPORTED',    color: C.green },
      estimated:   { text: 'ESTIMATED',   color: C.amber },
      unavailable: { text: 'UNAVAILABLE', color: C.gray  },
    },
  },
];
const BACKUP_STATE_MAPPINGS = [
  {
    type: 'value',
    options: {
      '-1': { text: 'In progress / unavailable', color: C.amber },
       '0': { text: 'Failed',                    color: C.red   },
       '1': { text: 'Completed',                 color: C.green },
    },
  },
];

// ── Panel-type builders ────────────────────────────────────────────────────────

function productStat(panel) {
  // Purple value, no background, sparkline area for trending
  panel.options = {
    ...panel.options,
    colorMode:   'value',
    graphMode:   'area',
    justifyMode: 'center',
    textMode:    'auto',
    wideLayout:  true,
  };
  if (!panel.fieldConfig) panel.fieldConfig = { defaults: {}, overrides: [] };
  panel.fieldConfig.defaults.color = PRODUCT_COLOR;
  return panel;
}

function healthStatBackground(panel) {
  // Full-cell background RED/GREEN — for SLO / uptime panels
  panel.options = {
    ...panel.options,
    colorMode:   'background',
    graphMode:   'none',
    justifyMode: 'center',
    textMode:    'auto',
    wideLayout:  true,
  };
  if (!panel.fieldConfig) panel.fieldConfig = { defaults: {}, overrides: [] };
  panel.fieldConfig.defaults.thresholds = BACKUP_THRESHOLDS;
  panel.fieldConfig.defaults.color = { mode: 'thresholds' };
  return panel;
}

function timeseries(panel, opts = {}) {
  const stacking = opts.stacked ? { group: 'A', mode: 'normal' } : { group: 'A', mode: 'none' };
  const legendCalcs = opts.analytic ? ['last', 'max', 'mean'] : [];
  const legendDisplay = opts.analytic ? 'table' : 'list';

  if (!panel.fieldConfig) panel.fieldConfig = { defaults: { custom: {} }, overrides: [] };
  if (!panel.fieldConfig.defaults) panel.fieldConfig.defaults = { custom: {} };
  panel.fieldConfig.defaults.custom = {
    ...panel.fieldConfig.defaults.custom,
    drawStyle:        'line',
    lineInterpolation: 'smooth',
    lineWidth:        2,
    fillOpacity:      12,
    gradientMode:     'opacity',
    showPoints:       'never',
    pointSize:        5,
    spanNulls:        false,
    stacking,
    axisCenteredZero: false,
    axisColorMode:    'text',
    axisPlacement:    'auto',
    barAlignment:     0,
    hideFrom: { legend: false, tooltip: false, viz: false },
    thresholdsStyle: { mode: 'off' },
    scaleDistribution: { type: 'linear' },
  };
  panel.options = {
    tooltip: { mode: 'multi', sort: 'desc' },
    legend:  { displayMode: legendDisplay, placement: 'bottom', calcs: legendCalcs },
  };
  return panel;
}

function bargauge(panel) {
  panel.options = {
    displayMode:  'gradient',
    orientation:  'horizontal',
    showUnfilled: true,
    minVizHeight: 10,
    minVizWidth:  0,
  };
  if (!panel.fieldConfig) panel.fieldConfig = { defaults: {}, overrides: [] };
  panel.fieldConfig.defaults.thresholds = CAPACITY_THRESHOLDS;
  panel.fieldConfig.defaults.color = { mode: 'thresholds' };
  return panel;
}

function healthTable(panel) {
  // Service/Worker health tables — coloured background cells for instant glance
  if (!panel.fieldConfig) panel.fieldConfig = { defaults: {}, overrides: [] };
  panel.fieldConfig.defaults.thresholds = HEALTH_THRESHOLDS;
  panel.fieldConfig.defaults.color = { mode: 'thresholds' };
  panel.fieldConfig.defaults.mappings = HEALTH_MAPPINGS;
  panel.fieldConfig.overrides = [
    {
      matcher: { id: 'byName', options: 'State' },
      properties: [
        {
          id: 'custom.cellOptions',
          value: { type: 'color-background', mode: 'basic' },
        },
        { id: 'custom.align', value: 'center' },
        { id: 'custom.width', value: 120 },
      ],
    },
    {
      matcher: { id: 'byName', options: 'service' },
      properties: [
        { id: 'custom.width', value: 200 },
      ],
    },
  ];
  panel.options = {
    cellHeight: 'md',
    showHeader: true,
    footer: { show: false },
  };
  return panel;
}

function confidenceTable(panel) {
  if (!panel.fieldConfig) panel.fieldConfig = { defaults: {}, overrides: [] };
  panel.fieldConfig.overrides = [
    {
      matcher: { id: 'byName', options: 'Confidence' },
      properties: [
        { id: 'mappings', value: CONF_MAPPINGS },
        { id: 'custom.align', value: 'center' },
        { id: 'custom.width', value: 160 },
        { id: 'custom.cellOptions', value: { type: 'color-background', mode: 'basic' } },
      ],
    },
    {
      matcher: { id: 'byName', options: 'Provider' },
      properties: [
        { id: 'custom.width', value: 200 },
      ],
    },
  ];
  panel.options = {
    cellHeight: 'md',
    showHeader: true,
    footer: { show: false },
  };
  return panel;
}

function stateTimeline(panel) {
  panel.options = {
    alignValue:  'left',
    mergeValues: true,
    rowHeight:   0.9,
    showValue:   'never',
    tooltip:     { mode: 'single', sort: 'none' },
    legend:      { calcs: [], displayMode: 'list', placement: 'bottom', showLegend: false },
  };
  if (!panel.fieldConfig) panel.fieldConfig = { defaults: {}, overrides: [] };
  panel.fieldConfig.defaults.thresholds = HEALTH_THRESHOLDS;
  panel.fieldConfig.defaults.color = { mode: 'thresholds' };
  panel.fieldConfig.defaults.mappings = HEALTH_MAPPINGS;
  return panel;
}

// ── Panel identity classification ─────────────────────────────────────────────
// We classify by panel ID and title to know exactly which design to apply.
function classifyAndEnhance(panel) {
  const t = (panel.title ?? '').toLowerCase();
  const id = panel.id;
  const type = panel.type;

  if (type === 'row' || type === 'text') return panel;

  // ── STAT panels ──────────────────────────────────────────────────────────────
  if (type === 'stat') {
    // Backup age / backup state / collector freshness → background colour (SLO panels)
    if (t.includes('backup') || t.includes('freshness') || t.includes('collector')) {
      panel.options = {
        colorMode:   'background',
        graphMode:   'none',
        justifyMode: 'center',
        textMode:    'auto',
        wideLayout:  true,
        reduceOptions: panel.options?.reduceOptions ?? { calcs: ['lastNotNull'], fields: '', values: false },
      };
      if (t.includes('backup age') || t.includes('backup freshness')) {
        panel.fieldConfig.defaults.thresholds = BACKUP_THRESHOLDS;
        panel.fieldConfig.defaults.color = { mode: 'thresholds' };
      } else if (t.includes('freshness') || t.includes('collector')) {
        panel.fieldConfig.defaults.thresholds = FRESHNESS_THRESHOLDS;
        panel.fieldConfig.defaults.color = { mode: 'thresholds' };
      } else if (t.includes('backup state')) {
        panel.fieldConfig.defaults.thresholds = HEALTH_THRESHOLDS;
        panel.fieldConfig.defaults.color = { mode: 'thresholds' };
        panel.fieldConfig.defaults.mappings = BACKUP_STATE_MAPPINGS;
      }
      return panel;
    }

    // Services healthy / connected feeds → green/red value (count of healthy)
    if (t.includes('services healthy') || t.includes('connected feeds')) {
      panel.options = {
        colorMode:   'value',
        graphMode:   'none',
        justifyMode: 'center',
        textMode:    'auto',
        wideLayout:  true,
        reduceOptions: panel.options?.reduceOptions ?? { calcs: ['lastNotNull'], fields: '', values: false },
      };
      panel.fieldConfig.defaults.thresholds = HEALTH_THRESHOLDS;
      panel.fieldConfig.defaults.color = { mode: 'thresholds' };
      return panel;
    }

    // Provider failures stat → red when non-zero
    if (t.includes('failures') || t.includes('error')) {
      panel.options = {
        colorMode:   'value',
        graphMode:   'area',
        justifyMode: 'center',
        textMode:    'auto',
        wideLayout:  true,
        reduceOptions: panel.options?.reduceOptions ?? { calcs: ['lastNotNull'], fields: '', values: false },
      };
      panel.fieldConfig.defaults.thresholds = {
        mode: 'absolute',
        steps: [{ color: C.green }, { color: C.red, value: 1 }],
      };
      panel.fieldConfig.defaults.color = { mode: 'thresholds' };
      return panel;
    }

    // All other stat panels are product/business metrics → purple sparkline
    return productStat(panel);
  }

  // ── TIMESERIES ───────────────────────────────────────────────────────────────
  if (type === 'timeseries') {
    const stacked = t.includes('queue') || t.includes('stacked') || t.includes('email');
    const analytic = t.includes('provider') || t.includes('ai') || t.includes('sweep') || t.includes('processing');
    return timeseries(panel, { stacked, analytic });
  }

  // ── BAR GAUGE ────────────────────────────────────────────────────────────────
  if (type === 'bargauge') {
    // Feature adoption: purple base, gradient
    if (t.includes('adoption') || t.includes('feature')) {
      panel.options = {
        displayMode:  'gradient',
        orientation:  'horizontal',
        showUnfilled: true,
        minVizHeight: 10,
        minVizWidth:  0,
      };
      panel.fieldConfig.defaults.thresholds = {
        mode: 'absolute',
        steps: [{ color: C.purple }],
      };
      panel.fieldConfig.defaults.color = { mode: 'fixed', fixedColor: C.purple };
      return panel;
    }
    return bargauge(panel);
  }

  // ── TABLE ────────────────────────────────────────────────────────────────────
  if (type === 'table') {
    if (t.includes('service health') || t.includes('worker health')) {
      return healthTable(panel);
    }
    if (t.includes('confidence') || t.includes('quota')) {
      return confidenceTable(panel);
    }
    // Capacity / break-first table: keep compact, add threshold coloring on Value col
    if (t.includes('break') || t.includes('capacity') || t.includes('exhaustion')) {
      if (!panel.fieldConfig) panel.fieldConfig = { defaults: {}, overrides: [] };
      panel.fieldConfig.defaults.thresholds = {
        mode: 'absolute',
        steps: [{ color: C.green }, { color: C.amber, value: 30 }, { color: C.red, value: 7 }],
      };
      panel.fieldConfig.defaults.color = { mode: 'thresholds' };
      panel.fieldConfig.overrides = [
        {
          matcher: { id: 'byName', options: 'Value' },
          properties: [
            { id: 'custom.cellOptions', value: { type: 'color-background', mode: 'basic' } },
            { id: 'custom.align', value: 'center' },
          ],
        },
      ];
      panel.options = { cellHeight: 'md', showHeader: true };
      return panel;
    }
    // Fallback table
    panel.options = { cellHeight: 'md', showHeader: true };
    return panel;
  }

  // ── STATE TIMELINE ───────────────────────────────────────────────────────────
  if (type === 'state-timeline') {
    return stateTimeline(panel);
  }

  return panel;
}

// ── Main ──────────────────────────────────────────────────────────────────────
async function main() {
  const files = (await fs.readdir(DIR)).filter(f => f.endsWith('.json'));
  for (const file of files) {
    const fp = path.join(DIR, file);
    const dashboard = JSON.parse(await fs.readFile(fp, 'utf8'));

    // Dashboard-level tweaks
    dashboard.graphTooltip = 1; // shared crosshair across all panels
    if (!dashboard.style) dashboard.style = 'dark'; // let Grafana decide at open; remove if you prefer light

    dashboard.panels = (dashboard.panels ?? []).map(p => {
      // Enhance nested panels in rows too
      if (p.panels?.length) p.panels = p.panels.map(classifyAndEnhance);
      return classifyAndEnhance(p);
    });

    await fs.writeFile(fp, JSON.stringify(dashboard, null, 2) + '\n');
    console.log(`✓  ${file}`);
  }
  console.log('\nAll 7 dashboards enhanced. Re-run `npm run observability:provision` to push to Grafana Cloud.');
}

main().catch(err => { console.error(err); process.exit(1); });
