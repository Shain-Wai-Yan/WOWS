import { dispatchQueuedEmails } from '../../../lib/email/delivery.ts';
import type { EmailStream } from '../../../database/models/outboundEmail.model.ts';

const EMAIL_QUEUE_DELAY_MS = 60_000;
export const TRANSACTIONAL_EMAIL_STREAMS: EmailStream[] = [
    'verification',
    'password-reset',
    'welcome',
    'alert',
];
const DIGEST_EMAIL_STREAMS: EmailStream[] = ['digest'];

type DispatchResult = { attempted: number; sent: number; queued: number };
type DispatchQueuedEmails = (limit: number, streams: EmailStream[]) => Promise<DispatchResult>;
type Schedule = (callback: () => void, delayMs: number) => unknown;

export interface EmailQueueLoopMetrics {
    totalRuns: number;
    totalErrors: number;
    totalAttempted: number;
    totalSent: number;
}

export function createEmailQueueLoop({
    dispatch = dispatchQueuedEmails,
    schedule = setTimeout,
    intervalMs = EMAIL_QUEUE_DELAY_MS,
    logError = (message: string, error: unknown) => console.error(message, error),
}: {
    dispatch?: DispatchQueuedEmails;
    schedule?: Schedule;
    intervalMs?: number;
    logError?: (message: string, error: unknown) => void;
} = {}) {
    let started = false;
    let running = false;
    const metrics: EmailQueueLoopMetrics = {
        totalRuns: 0,
        totalErrors: 0,
        totalAttempted: 0,
        totalSent: 0,
    };

    async function drain(label: string, streams: EmailStream[]): Promise<boolean> {
        try {
            const result = await dispatch(50, streams);
            metrics.totalAttempted += result.attempted;
            metrics.totalSent += result.sent;
            return true;
        } catch (error) {
            logError(`[email-queue-loop] ${label} drain failed`, error);
            return false;
        }
    }

    async function runOnce(): Promise<boolean> {
        if (running) return false;
        running = true;
        try {
            // Transactional mail always gets first access to provider capacity.
            const transactionalOk = await drain('transactional', TRANSACTIONAL_EMAIL_STREAMS);
            const digestOk = await drain('digest', DIGEST_EMAIL_STREAMS);
            metrics.totalRuns += 1;
            if (!transactionalOk || !digestOk) metrics.totalErrors += 1;
            return true;
        } finally {
            running = false;
        }
    }

    function scheduleNext(): void {
        schedule(() => {
            void runOnce().finally(scheduleNext);
        }, intervalMs);
    }

    function start(): void {
        if (started) return;
        started = true;
        scheduleNext();
    }

    function getMetrics(): EmailQueueLoopMetrics {
        return { ...metrics };
    }

    return { start, runOnce, getMetrics };
}

export const emailQueueLoop = createEmailQueueLoop();
