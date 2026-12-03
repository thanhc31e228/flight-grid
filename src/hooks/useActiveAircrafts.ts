import { useAirCraftContext } from "../context/MakerContext";

import { useExerciseContext } from "../context/ExerciseContext";
import { useAppMode } from "../components/AppModeContext";

export function useActiveAircrafts() {
  const { appMode } = useAppMode();

  const live = useAirCraftContext();

  const exercise = useExerciseContext();

  return appMode === "live" ? live : exercise;
}
