"use client";

import { createContext, useContext, type ReactNode } from "react";

const GoogleAuthAvailability = createContext(false);

export function GoogleAuthAvailabilityProvider({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  return <GoogleAuthAvailability.Provider value={enabled}>{children}</GoogleAuthAvailability.Provider>;
}

export function useGoogleAuthAvailable() {
  return useContext(GoogleAuthAvailability);
}
