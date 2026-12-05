import { PLAYBACK_SEGMENT_DURATION } from "../../MapTiler/playback/playback.utils";

export type WaypointTimeOptions = {
  mode: "live" | "exercise";

  // Thời gian xuất hiện của từng máy bay, đơn vị ms
  startOffsets?: ReadonlyMap<string, number>;
};

export const DEFAULT_TIME_OPTIONS: WaypointTimeOptions = {
  mode: "live",
};

// Định dạng thời gian bài tập: 00, 01, 02...
export function formatExercisePointTime(
  startOffset: number,
  pointIndex: number,
): string {
  const elapsedMs = startOffset + pointIndex * PLAYBACK_SEGMENT_DURATION;

  const minutes = Math.floor(Math.max(0, elapsedMs) / 60_000);

  return String(minutes).padStart(2, "0");
}

// Lấy thời gian hiển thị của point trong bài tập
export function getExercisePointTime(
  aircraftId: string,
  pointIndex: number,
  options: WaypointTimeOptions,
): string {
  const startOffset = options.startOffsets?.get(aircraftId) ?? 0;

  return formatExercisePointTime(startOffset, pointIndex);
}
