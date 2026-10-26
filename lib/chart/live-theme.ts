import { chartingLibraryOverrides, type ResolvedTheme } from "../widget-theme.ts";

interface ThemeWidget {
  changeTheme: (theme: ResolvedTheme, options: { disableUndo: boolean }) => Promise<void>;
  applyOverrides: (overrides: Record<string, unknown>) => void;
}

/** Update one live widget; never save/load, rebuild it, or touch its studies. */
export function createLiveChartTheme(widget: ThemeWidget, initial: ResolvedTheme, onError: (error: unknown) => void) {
  let applied = initial;
  let generation = 0;
  let disposed = false;
  let queue = Promise.resolve();
  return {
    setTheme(theme: ResolvedTheme) {
      const request = ++generation;
      queue = queue.then(async () => {
        if (disposed || request !== generation || applied === theme) return;
        await widget.changeTheme(theme, { disableUndo: true });
        if (disposed) return;
        applied = theme;
        if (request === generation) widget.applyOverrides(chartingLibraryOverrides(theme));
      }).catch((error: unknown) => { if (!disposed) onError(error); });
      return queue;
    },
    dispose() { disposed = true; generation++; },
  };
}
