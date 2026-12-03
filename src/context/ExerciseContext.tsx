import { createContext, useContext, type ReactNode } from "react";

import { useExerciseAircrafts } from "../hooks/useExerciseAircrafts";

type ExerciseContextType = ReturnType<typeof useExerciseAircrafts> & {
  removeAirCraft: ReturnType<typeof useExerciseAircrafts>["removeAircraft"];
};

const ExerciseContext = createContext<ExerciseContextType | undefined>(
  undefined,
);

export default function ExerciseProvider({
  children,
}: {
  children: ReactNode;
}) {
  const exerciseState = useExerciseAircrafts();

  const value: ExerciseContextType = {
    ...exerciseState,

    removeAirCraft: exerciseState.removeAircraft,
  };

  return (
    <ExerciseContext.Provider value={value}>
      {children}
    </ExerciseContext.Provider>
  );
}

export function useExerciseContext() {
  const context = useContext(ExerciseContext);

  if (!context) {
    throw new Error("useExerciseContext must be used inside ExerciseProvider");
  }

  return context;
}
