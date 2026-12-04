import { Point } from "../components/MapTiler/types/map.types";
import { AirCraft } from "./aircraft.type";

export type ExerciseEventType = "START" | "POINT" | "STOP";

export type ExerciseEvent = {
  type: ExerciseEventType;
  senderId: string;
  sessionId: string;
  exerciseId: string;
  timestamp: number;

  aircraftId?: string;
  aircraft?: Omit<AirCraft, "points">;
  point?: Point;
  elapsedMs?: number; // ms kể từ lúc chạy bài tập
  pointIndex?: number;
};
