export type ProbeResult<T> = {
  health: 1 | 0 | -2;
  checkedAtSeconds?: number;
  durationSeconds?: number;
  value?: T;
};

/** Runs one dependency observation behind a hard deadline and never throws. */
export async function runBoundedProbe<T>(
  isConfigured: boolean,
  timeoutMs: number,
  operation: (signal: AbortSignal) => Promise<T>,
): Promise<ProbeResult<T>> {
  if (!isConfigured) return { health: -2 };
  const startedAt = Date.now();
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const value = await Promise.race([
      operation(controller.signal),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          reject(new Error('observability probe timed out'));
        }, timeoutMs);
        timer.unref?.();
      }),
    ]);
    return {
      health: 1,
      checkedAtSeconds: Date.now() / 1_000,
      durationSeconds: (Date.now() - startedAt) / 1_000,
      value,
    };
  } catch {
    return {
      health: 0,
      checkedAtSeconds: Date.now() / 1_000,
      durationSeconds: (Date.now() - startedAt) / 1_000,
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}
