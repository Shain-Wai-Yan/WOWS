import { useSyncExternalStore } from 'react';

const subscribe = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

/**
 * False for SSR and React's first hydration snapshot, then true on the client.
 * This keeps browser-cached external stores from changing the initial markup.
 */
export default function useHydrated(): boolean {
  return useSyncExternalStore(subscribe, getClientSnapshot, getServerSnapshot);
}
