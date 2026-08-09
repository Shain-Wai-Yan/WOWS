'use client';

import { useCallback, useEffect, useRef } from 'react';

export function useDebounce(callback: () => void, delayMs: number) {
    const pendingTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

    const cancelPending = useCallback(() => {
        if (pendingTimer.current !== undefined) {
            clearTimeout(pendingTimer.current);
            pendingTimer.current = undefined;
        }
    }, []);

    useEffect(() => cancelPending, [cancelPending]);

    return useCallback(() => {
        cancelPending();
        pendingTimer.current = setTimeout(callback, delayMs);
    }, [callback, delayMs, cancelPending]);
}
