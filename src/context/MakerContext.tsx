import { createContext, useContext, type ReactNode } from "react";

import { useAircrafts } from "../hooks/useAircrafts";

type AirCraftContextType = ReturnType<typeof useAircrafts> & {
  removeAirCraft: ReturnType<typeof useAircrafts>["removeAircraft"];
};

const AirCraftContext = createContext<AirCraftContextType | undefined>(
  undefined,
);

export default function MakerProvider({ children }: { children: ReactNode }) {
  const aircraftState = useAircrafts();

  const value: AirCraftContextType = {
    ...aircraftState,
    removeAirCraft: aircraftState.removeAircraft,
  };

  return (
    <AirCraftContext.Provider value={value}>
      {children}
    </AirCraftContext.Provider>
  );
}

export function useAirCraftContext() {
  const context = useContext(AirCraftContext);

  if (!context) {
    throw new Error("useAirCraftContext must be used inside MakerProvider");
  }

  return context;
}
