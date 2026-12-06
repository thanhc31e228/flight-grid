import { useCallback, useMemo, useRef, useState } from "react";

import type { AirCraft, Point } from "../components/MapTiler/types/map.types";

import type { CreateAircraftInput } from "./useAircrafts";

import distance from "@turf/distance";
import { point as turfPoint } from "@turf/helpers";

import { useUser } from "../context/UserContext";
import { getAircraftColor } from "../utils/aircraft-color";
import { AircraftStatus } from "../types/aircraft.type";

export type ExerciseAircraftMode = "idle" | "recording" | "playback";

export type RecordingEntry = {
  aircraft: AirCraft;
  startOffset: number;
};

const SEGMENT_DURATION_SECONDS = 30;

function cloneAircraft(aircraft: AirCraft): AirCraft {
  return {
    ...aircraft,
    points: aircraft.points.map((p) => ({ ...p })),
  };
}

export function useExerciseAircrafts() {
  const { user } = useUser();

  // ======================================
  // STATE
  // ======================================

  const [mode, setMode] = useState<ExerciseAircraftMode>("idle");

  const modeRef = useRef<ExerciseAircraftMode>("idle");

  const aircraftsRef = useRef<AirCraft[]>([]);

  const [aircrafts, setAircrafts] = useState<AirCraft[]>([]);

  const [selectedAircraftId, setSelectedAircraftId] = useState<string | null>(
    null,
  );

  const offsetsRef = useRef(new Map<string, number>());

  const startedRef = useRef(0);

  // ======================================
  // MODE
  // ======================================

  const changeMode = useCallback((next: ExerciseAircraftMode) => {
    modeRef.current = next;
    setMode(next);
  }, []);

  // ======================================
  // COMMIT STATE
  // ======================================

  const commitAircrafts = useCallback((updated: AirCraft[]) => {
    aircraftsRef.current = updated;
    setAircrafts(updated);

    // Máy bay đầu tiên luôn xuất hiện ở giây 0
    const first = updated[0];

    if (first) {
      offsetsRef.current.set(first.id, 0);
    }

    setSelectedAircraftId((prev) =>
      updated.some((a) => a.id === prev) ? prev : null,
    );
  }, []);

  // ======================================
  // SELECT AIRCRAFT
  // ======================================

  const aircraftSelected = useMemo(
    () => aircrafts.find((a) => a.id === selectedAircraftId) ?? null,
    [aircrafts, selectedAircraftId],
  );

  const setAircraftSelected = useCallback((aircraft: AirCraft | null) => {
    setSelectedAircraftId(aircraft?.id ?? null);
  }, []);

  const getAircraftById = useCallback((aircraftId: string) => {
    return aircraftsRef.current.find((a) => a.id === aircraftId);
  }, []);

  const getLastPoint = useCallback(
    (aircraftId: string): Point | undefined => {
      return getAircraftById(aircraftId)?.points.at(-1);
    },
    [getAircraftById],
  );

  // ======================================
  // RECORDING / EDITING
  // ======================================

  const startRecording = useCallback(
    (
      initialEntries: {
        aircraft: AirCraft;
        startOffset?: number;
      }[] = [],
    ) => {
      if (!user) return false;

      if (modeRef.current === "recording") {
        return false;
      }

      offsetsRef.current.clear();

      const initialAircrafts = initialEntries.map(({ aircraft }) =>
        cloneAircraft(aircraft),
      );

      initialEntries.forEach(({ aircraft, startOffset }, index) => {
        offsetsRef.current.set(
          aircraft.id,
          index === 0 ? 0 : Math.max(0, startOffset ?? 0),
        );
      });

      startedRef.current = performance.now();

      changeMode("recording");

      commitAircrafts(initialAircrafts);

      setSelectedAircraftId(null);

      return true;
    },
    [user, changeMode, commitAircrafts],
  );

  const getRecordingElapsed = useCallback(() => {
    if (modeRef.current !== "recording") {
      return 0;
    }

    return Math.round(performance.now() - startedRef.current);
  }, []);

  const getRecordingEntries = useCallback((): RecordingEntry[] => {
    return aircraftsRef.current.map((aircraft, index) => ({
      aircraft: cloneAircraft(aircraft),

      startOffset: index === 0 ? 0 : (offsetsRef.current.get(aircraft.id) ?? 0),
    }));
  }, []);

  const stopRecording = useCallback(() => {
    if (modeRef.current !== "recording") {
      return [];
    }

    const entries = getRecordingEntries();

    offsetsRef.current.clear();

    commitAircrafts([]);

    changeMode("idle");

    return entries;
  }, [getRecordingEntries, commitAircrafts, changeMode]);

  // ======================================
  // PLAYBACK
  // ======================================

  const startPlayback = useCallback(() => {
    if (modeRef.current === "recording") {
      return false;
    }

    if (modeRef.current === "playback") {
      return true;
    }

    commitAircrafts([]);

    changeMode("playback");

    return true;
  }, [commitAircrafts, changeMode]);

  const stopPlayback = useCallback(() => {
    if (modeRef.current !== "playback") {
      return;
    }

    commitAircrafts([]);

    changeMode("idle");
  }, [commitAircrafts, changeMode]);

  // ======================================
  // PERMISSION
  // ======================================

  const canEditAircraft = useCallback(
    (aircraftId: string) => {
      return (
        !!user &&
        modeRef.current === "recording" &&
        !!getAircraftById(aircraftId)
      );
    },
    [user, getAircraftById],
  );

  // ======================================
  // UPDATE AIRCRAFT LOCAL
  // ======================================

  const patchAircraft = useCallback(
    (
      aircraftId: string,
      updater: (aircraft: AirCraft) => AirCraft,
    ): boolean => {
      if (!canEditAircraft(aircraftId)) {
        return false;
      }

      const updated = aircraftsRef.current.map((aircraft) =>
        aircraft.id === aircraftId ? updater(aircraft) : aircraft,
      );

      commitAircrafts(updated);

      return true;
    },
    [canEditAircraft, commitAircrafts],
  );

  // ======================================
  // ADD AIRCRAFT
  // ======================================

  const addAircraft = useCallback(
    async (
      input: CreateAircraftInput,
      startOffset?: number,
    ): Promise<AirCraft | null> => {
      if (!user || modeRef.current !== "recording") {
        return null;
      }

      if (!input.id.trim()) return null;

      if (getAircraftById(input.id)) {
        console.warn("ID máy bay đã tồn tại!");
        return null;
      }

      if (input.points.length === 0) {
        return null;
      }

      const aircraft: AirCraft = {
        ...input,

        createdBy: user.userId,
        createdByUsername: user.username,

        color: getAircraftColor(input.id),

        points: input.points.map((p) => ({ ...p })),
      };

      const isFirst = aircraftsRef.current.length === 0;

      // Không phụ thuộc thời gian thực khi tạo bài tập
      const offset = isFirst ? 0 : (startOffset ?? 0);

      if (!Number.isFinite(offset) || offset < 0) {
        return null;
      }
      offsetsRef.current.set(aircraft.id, offset);

      commitAircrafts([...aircraftsRef.current, aircraft]);

      setSelectedAircraftId(aircraft.id);

      return aircraft;
    },
    [user, getAircraftById, getRecordingElapsed, commitAircrafts],
  );

  // ======================================
  // APPEARANCE TIME
  // ======================================

  const updateStartOffset = useCallback(
    (aircraftId: string, startOffset: number) => {
      if (!canEditAircraft(aircraftId)) {
        return false;
      }

      if (!Number.isFinite(startOffset) || startOffset < 0) {
        return false;
      }

      const isFirst = aircraftsRef.current[0]?.id === aircraftId;

      offsetsRef.current.set(aircraftId, isFirst ? 0 : startOffset);

      // Tạo state mới để ExercisePanel cập nhật
      commitAircrafts([...aircraftsRef.current]);

      return true;
    },
    [canEditAircraft, commitAircrafts],
  );

  // ======================================
  // ADD POINT
  // ======================================

  const addPoint = useCallback(
    async (aircraftId: string, point: Point): Promise<number> => {
      const success = patchAircraft(aircraftId, (aircraft) => {
        const previousPoint = aircraft.points.at(-1);

        let speed = aircraft.speed ?? 0;

        if (previousPoint) {
          const distanceMeters = distance(
            turfPoint([previousPoint.lng, previousPoint.lat]),
            turfPoint([point.lng, point.lat]),
            { units: "meters" },
          );

          speed = distanceMeters / SEGMENT_DURATION_SECONDS;
        }

        return {
          ...aircraft,
          speed,
          points: [...aircraft.points, { ...point }],
        };
      });

      if (!success) return 0;

      return getAircraftById(aircraftId)?.points.length ?? 0;
    },
    [patchAircraft, getAircraftById],
  );

  // ======================================
  // UPDATE SPEED
  // ======================================

  const updateSpeed = useCallback(
    async (aircraftId: string, speed: number) => {
      if (!Number.isFinite(speed) || speed < 0) {
        return false;
      }

      return patchAircraft(aircraftId, (aircraft) => ({
        ...aircraft,
        speed,
      }));
    },
    [patchAircraft],
  );
  // ======================================
  // UPDATE AIRCRAFT STATUS
  // ======================================

  const updateStatus = useCallback(
    async (aircraftId: string, status: AircraftStatus): Promise<boolean> => {
      const aircraft = getAircraftById(aircraftId);

      if (!aircraft || aircraft.points.length === 0) {
        return false;
      }

      return patchAircraft(aircraftId, (current) => ({
        ...current,
        status,
      }));
    },
    [getAircraftById, patchAircraft],
  );
  // ======================================
  // UPDATE AIRCRAFT DETAILS
  // ======================================

  const updateAircraft = useCallback(
    async (aircraftId: string, details: AirCraft) => {
      return patchAircraft(aircraftId, (aircraft) => {
        const [first, ...rest] = aircraft.points;

        return {
          ...aircraft,

          aircraftCode: details.aircraftCode,
          altitude: details.altitude,
          appearanceTime: details.appearanceTime,

          points: first
            ? [
                {
                  ...first,
                  appearanceTime: details.appearanceTime,
                },
                ...rest,
              ]
            : aircraft.points,
        };
      });
    },
    [patchAircraft],
  );

  // ======================================
  // REMOVE AIRCRAFT
  // ======================================

  const removeAircraft = useCallback(
    async (aircraftId: string): Promise<number> => {
      if (!canEditAircraft(aircraftId)) {
        return aircraftsRef.current.length;
      }

      const updated = aircraftsRef.current.filter(
        (aircraft) => aircraft.id !== aircraftId,
      );

      offsetsRef.current.delete(aircraftId);

      commitAircrafts(updated);

      return updated.length;
    },
    [canEditAircraft, commitAircrafts],
  );

  // ======================================
  // UNDO POINT
  // ======================================

  const undoPoint = useCallback(
    async (aircraftId: string): Promise<number> => {
      const aircraft = getAircraftById(aircraftId);

      if (!aircraft) return 0;

      if (!canEditAircraft(aircraftId)) {
        return aircraft.points.length;
      }

      if (aircraft.points.length <= 1) {
        await removeAircraft(aircraftId);
        return 0;
      }

      patchAircraft(aircraftId, (current) => ({
        ...current,
        points: current.points.slice(0, -1),
      }));

      return getAircraftById(aircraftId)?.points.length ?? 0;
    },
    [getAircraftById, canEditAircraft, removeAircraft, patchAircraft],
  );

  // ======================================
  // DELETE POINT
  // ======================================

  const deletePoint = useCallback(
    async (aircraftId: string, pointIndex: number): Promise<boolean> => {
      const aircraft = getAircraftById(aircraftId);

      if (!aircraft || !canEditAircraft(aircraftId)) {
        return false;
      }

      if (
        !Number.isInteger(pointIndex) ||
        pointIndex < 0 ||
        pointIndex >= aircraft.points.length
      ) {
        return false;
      }

      if (aircraft.points.length === 1) {
        await removeAircraft(aircraftId);
        return true;
      }

      return patchAircraft(aircraftId, (current) => ({
        ...current,

        points: current.points.filter((_, index) => index !== pointIndex),
      }));
    },
    [getAircraftById, canEditAircraft, removeAircraft, patchAircraft],
  );

  // ======================================
  // CLEAR POINTS
  // ======================================

  const clearPoints = useCallback(
    async (aircraftId: string) => {
      if (!canEditAircraft(aircraftId)) {
        return false;
      }

      await removeAircraft(aircraftId);

      return true;
    },
    [canEditAircraft, removeAircraft],
  );

  // ======================================
  // SET ROUTE
  // ======================================

  const setRoute = useCallback(
    async (aircraftId: string, points: Point[]) => {
      if (!canEditAircraft(aircraftId)) {
        return false;
      }

      if (points.length === 0) {
        await removeAircraft(aircraftId);
        return true;
      }

      return patchAircraft(aircraftId, (aircraft) => ({
        ...aircraft,

        points: points.map((p) => ({ ...p })),
      }));
    },
    [canEditAircraft, removeAircraft, patchAircraft],
  );

  // ======================================
  // PUBLIC API
  // ======================================

  return {
    mode,

    isRecording: mode === "recording",
    isPlayback: mode === "playback",

    startRecording,
    stopRecording,

    startPlayback,
    stopPlayback,

    getRecordingEntries,
    getRecordingElapsed,

    updateStartOffset,

    aircrafts,
    aircraftsRef,

    selectedAircraftId,
    aircraftSelected,

    setSelectedAircraftId,
    setAircraftSelected,

    getAircraftById,
    getLastPoint,
    canEditAircraft,

    addAircraft,
    addPoint,
    updateStatus,
    updateAircraft,
    updateSpeed,

    removeAircraft,
    undoPoint,
    clearPoints,
    deletePoint,
    setRoute,
  };
}
