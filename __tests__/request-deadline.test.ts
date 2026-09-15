import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createAiRequestDeadline } from '../lib/ai-analyst/request-deadline';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

it('active streaming can continue past 25 seconds without the connection timeout aborting it', () => {
  const deadline = createAiRequestDeadline(new AbortController().signal, 150_000);
  vi.advanceTimersByTime(20_000);
  deadline.activity();
  for (let i = 0; i < 4; i++) {
    vi.advanceTimersByTime(20_000);
    expect(deadline.signal.aborted).toBe(false);
    deadline.activity();
  }
  deadline.dispose();
  expect(vi.getTimerCount()).toBe(0);
});

it('times out missing headers and idle response bodies separately', () => {
  const connection = createAiRequestDeadline(new AbortController().signal, 150_000);
  vi.advanceTimersByTime(25_000);
  expect(connection.signal.aborted).toBe(true);
  const stream = createAiRequestDeadline(new AbortController().signal, 150_000);
  stream.activity();
  vi.advanceTimersByTime(44_999);
  expect(stream.signal.aborted).toBe(false);
  vi.advanceTimersByTime(1);
  expect(stream.signal.aborted).toBe(true);
  expect(vi.getTimerCount()).toBe(0);
});

it('caps total time even when the provider keeps emitting chunks', () => {
  const deadline = createAiRequestDeadline(new AbortController().signal, 60_000);
  for (let i = 0; i < 3; i++) {
    deadline.activity();
    vi.advanceTimersByTime(20_000);
  }
  expect(deadline.signal.aborted).toBe(true);
  expect(vi.getTimerCount()).toBe(0);
});

it('cancels on disconnect, including an already-disconnected client', () => {
  const request = new AbortController();
  const deadline = createAiRequestDeadline(request.signal, 150_000);
  request.abort();
  expect(deadline.signal.aborted).toBe(true);
  const alreadyAborted = createAiRequestDeadline(request.signal, 150_000);
  expect(alreadyAborted.signal.aborted).toBe(true);
  expect(vi.getTimerCount()).toBe(0);
});
