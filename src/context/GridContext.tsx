import { createContext, useContext, type ReactNode } from "react";

import { useGridLabels } from "../hooks/useGridLabels";

type GridContextType = ReturnType<typeof useGridLabels>;

const GridContext = createContext<GridContextType | undefined>(undefined);

export default function GridProvider({ children }: { children: ReactNode }) {
  const gridState = useGridLabels();

  return (
    <GridContext.Provider value={gridState}>{children}</GridContext.Provider>
  );
}

export function useGridContext() {
  const context = useContext(GridContext);

  if (!context) {
    throw new Error("useGridContext must be used inside GridProvider");
  }

  return context;
}
