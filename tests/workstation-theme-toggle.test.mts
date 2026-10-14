import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

test('AdvancedChart toolbar structure conforms to user specifications', () => {
  const filePath = path.resolve(process.cwd(), 'components/AdvancedChart.tsx');
  const content = fs.readFileSync(filePath, 'utf-8');

  // 1. Verify Fullscreen button is removed on workstation route
  assert.ok(
    !content.includes("title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}"),
    'Fullscreen button should be removed from header toolbar'
  );
  assert.ok(
    content.includes('!isWorkstationRoute && ('),
    'Workstation link should only render when !isWorkstationRoute'
  );

  // 2. Verify Dark Mode toggle is placed between chart style and indicator tools
  const chartStyleIdx = content.indexOf('aria-label="Chart style"');
  const darkModeIdx = content.indexOf('Dark Mode Toggle');
  const analysisToolsIdx = content.indexOf('aria-label="Analysis tools"');

  assert.ok(chartStyleIdx !== -1, 'Chart style button group exists');
  assert.ok(darkModeIdx !== -1, 'Dark Mode Toggle exists');
  assert.ok(analysisToolsIdx !== -1, 'Analysis tools group exists');

  assert.ok(
    chartStyleIdx < darkModeIdx && darkModeIdx < analysisToolsIdx,
    'Dark Mode toggle must be positioned strictly between Chart style and Indicators (analysis tools)'
  );

  // 3. Verify Dark Mode toggle has switch role, aria-checked, next-themes hook, and high-contrast text
  assert.ok(content.includes('useTheme()'), 'Uses next-themes useTheme hook');
  assert.ok(content.includes('role="switch"'), 'Toggle button has switch role');
  assert.ok(content.includes('aria-checked={isDark}'), 'Toggle button has aria-checked binding');
  assert.ok(content.includes('Dark Mode'), 'Contains Dark Mode label text');
  assert.ok(content.includes('text-[#131722]'), 'Dark Mode label uses high-contrast text in light mode');
  assert.ok(content.includes('bg-[#2962FF]'), 'Uses TradingView active blue for checked state');

  // 4. Verify Data Window button is NOT in the AdvancedChart toolbar
  assert.ok(
    !content.includes('Table2'),
    'Data window button should not be present in AdvancedChart toolbar'
  );
  assert.ok(
    !content.includes('dataWindowOpen'),
    'dataWindowOpen state should not be present in AdvancedChart'
  );
});
