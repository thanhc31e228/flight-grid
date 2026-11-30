import type { ExerciseEntry } from "./playback.types";
export type SavedExercise = {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  entries: ExerciseEntry[];
};
export const EXERCISE_STORAGE_KEY = "map.exercises.v1";
export function createExerciseId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}
export function formatExerciseDate(timestamp: number): string {
  return new Date(timestamp).toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}
export function defaultExerciseName(timestamp: number): string {
  return `Bài tập ${formatExerciseDate(timestamp)}`;
}
export function cloneAircraft<T>(aircraft: T): T {
  return JSON.parse(JSON.stringify(aircraft)) as T;
}
function isValidExercise(value: unknown): value is SavedExercise {
  if (!value || typeof value !== "object") return false;
  const ex = value as Partial<SavedExercise>;
  return (
    typeof ex.id === "string" &&
    typeof ex.name === "string" &&
    Array.isArray(ex.entries) &&
    ex.entries.every(
      (e) => !!e && !!e.aircraft && Array.isArray(e.aircraft.points),
    )
  );
}
export function loadExercises(): SavedExercise[] {
  try {
    const data: unknown = JSON.parse(
      localStorage.getItem(EXERCISE_STORAGE_KEY) ?? "[]",
    );
    return Array.isArray(data)
      ? data
          .filter(isValidExercise)
          .map((ex) => ({
            ...ex,
            createdAt:
              typeof ex.createdAt === "number" ? ex.createdAt : Date.now(),
            updatedAt:
              typeof ex.updatedAt === "number" ? ex.updatedAt : Date.now(),
          }))
      : [];
  } catch (error) {
    console.error(error);
    return [];
  }
}
export function saveExercises(exercises: SavedExercise[]): void {
  localStorage.setItem(EXERCISE_STORAGE_KEY, JSON.stringify(exercises));
}
