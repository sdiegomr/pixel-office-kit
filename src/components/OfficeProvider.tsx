"use client";

import { createContext, useContext } from "react";
import { useOfficeState } from "@/hooks/useOfficeState";

type OfficeContextValue = ReturnType<typeof useOfficeState>;

const OfficeContext = createContext<OfficeContextValue | null>(null);

export function OfficeProvider({ children }: { children: React.ReactNode }) {
  const value = useOfficeState();
  return <OfficeContext.Provider value={value}>{children}</OfficeContext.Provider>;
}

export function useOffice(): OfficeContextValue {
  const ctx = useContext(OfficeContext);
  if (!ctx) throw new Error("useOffice must be used inside OfficeProvider");
  return ctx;
}
