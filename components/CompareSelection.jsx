"use client";

import { createContext, useCallback, useContext, useState } from "react";

const MAX_COMPARE_PROFILES = 4;

const CompareSelectionContext = createContext(null);

export function CompareSelectionProvider({ children }) {
  const [selectedIds, setSelectedIds] = useState([]);

  const toggle = useCallback((id) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((existing) => existing !== id);
      if (prev.length >= MAX_COMPARE_PROFILES) return prev;
      return [...prev, id];
    });
  }, []);

  const clear = useCallback(() => setSelectedIds([]), []);

  return (
    <CompareSelectionContext.Provider value={{ selectedIds, toggle, clear, maxProfiles: MAX_COMPARE_PROFILES }}>
      {children}
    </CompareSelectionContext.Provider>
  );
}

export function useCompareSelection() {
  const ctx = useContext(CompareSelectionContext);
  if (!ctx) {
    throw new Error("useCompareSelection must be used within a CompareSelectionProvider");
  }
  return ctx;
}
