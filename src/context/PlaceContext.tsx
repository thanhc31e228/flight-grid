import { createContext, useContext, type ReactNode } from "react";

import { usePlaces } from "../hooks/usePlaces";

type PlaceContextType = ReturnType<typeof usePlaces>;

const PlaceContext = createContext<PlaceContextType | undefined>(undefined);

export default function PlaceProvider({ children }: { children: ReactNode }) {
  const placeState = usePlaces();

  return (
    <PlaceContext.Provider value={placeState}>{children}</PlaceContext.Provider>
  );
}

export function usePlaceContext() {
  const context = useContext(PlaceContext);

  if (!context) {
    throw new Error("usePlaceContext must be used inside PlaceProvider");
  }

  return context;
}
