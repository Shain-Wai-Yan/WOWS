/** Separate connection, inactivity and total budgets for one provider attempt. */
export function createAiRequestDeadline(
  requestSignal: AbortSignal,
  remainingMs: number,
  options: { headersMs?: number; inactivityMs?: number } = {},
) {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout>;
  let disposed = false;
  const dispose = () => {
    disposed = true;
    clearTimeout(timer);
    clearTimeout(totalTimer);
    requestSignal.removeEventListener('abort', abort);
  };
  const abort = () => {
    controller.abort();
    dispose();
  };
  const arm = (ms: number) => {
    if (disposed) return;
    clearTimeout(timer);
    timer = setTimeout(abort, ms);
  };
  arm(options.headersMs ?? 25_000);
  const totalTimer = setTimeout(abort, Math.max(0, remainingMs));
  requestSignal.addEventListener('abort', abort, { once: true });
  if (requestSignal.aborted) abort();
  return {
    signal: controller.signal,
    // Replaces the header timer, and is refreshed after every body chunk.
    activity: () => arm(options.inactivityMs ?? 45_000),
    abort,
    dispose,
  };
}
