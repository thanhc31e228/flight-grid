import type { Point } from "../components/MapTiler/types/map.types";
import type { AirCraft } from "./aircraft.type";

export type ExerciseEventType = "START" | "POINT" | "STOP" | "PAUSE" | "RESUME";

export type ExerciseEvent = {
  type: ExerciseEventType;
  senderId: string;
  sessionId: string;
  exerciseId: string;
  timestamp: number;

  aircraftId?: string;
  // POINT thuong: metadata. POINT dong bo sau tua: them prefix points.
  aircraft?: Omit<AirCraft, "points"> & { points?: Point[] };
  point?: Point;
  elapsedMs?: number;
  pointIndex?: number;
  // Thời điểm máy bay xuất hiện kể từ lúc bắt đầu bài tập
  startOffset?: number;
};
