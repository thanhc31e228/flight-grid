import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { AirCraft, Point } from "../components/MapTiler/types/map.types";

import distance from "@turf/distance";
import { point as turfPoint } from "@turf/helpers";

import { getAircraftColor } from "../utils/aircraft-color";
import { useUser } from "../context/UserContext";

import { aircraftService } from "../services/aircraft/aircraft.service";
import { AircraftAction } from "../types/aircraft-event.type";
import { useAircraftSocket } from "./useAircraftSocket";
export type CreateAircraftInput = Omit<
  AirCraft,
  "createdBy" | "createdByUsername"
>;
export type AircraftMode = "live" | "recording" | "playback";
type Scope = "live" | "recording";

export function useAircrafts() {
  const { user } = useUser();

  // ======================================
  // STATE
  // ======================================

  const modeRef = useRef<AircraftMode>("live");
  const [mode, setMode] = useState<AircraftMode>("live");
  const liveRef = useRef<AirCraft[]>([]);
  const exerciseRef = useRef<AirCraft[]>([]);
  const offsets = useRef(new Map<string, number>());
  const started = useRef(0);
  const previousSelection = useRef<string | null>(null);
  const aircraftsRef = useRef<AirCraft[]>([]);

  const [aircrafts, setAircrafts] = useState<AirCraft[]>([]);

  const [selectedAircraftId, setSelectedAircraftId] = useState<string | null>(
    null,
  );

  // Lưu user mới nhất để tránh stale closure
  const userRef = useRef(user);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  // ======================================
  // SELECT AIRCRAFT
  // ======================================

  const aircraftSelected = useMemo(
    () =>
      aircrafts.find((aircraft) => aircraft.id === selectedAircraftId) ?? null,
    [aircrafts, selectedAircraftId],
  );

  const setAircraftSelected = useCallback((aircraft: AirCraft | null) => {
    setSelectedAircraftId(aircraft?.id ?? null);
  }, []);

  // ======================================
  // COMMIT STATE
  // ======================================

  const commitAircrafts = useCallback((updated: AirCraft[], scope: Scope) => {
    (scope === "live" ? liveRef : exerciseRef).current = updated;
    if (modeRef.current === scope) {
      aircraftsRef.current = updated;
      setAircrafts(updated);
    }
  }, []);

  const enterMode = useCallback(
    (next: "recording" | "playback") => {
      if (modeRef.current !== "live") return false;
      previousSelection.current = selectedAircraftId;
      modeRef.current = next;
      aircraftsRef.current = [];
      setAircrafts([]);
      setSelectedAircraftId(null);
      setMode(next);
      return true;
    },
    [selectedAircraftId],
  );
  const restoreLive = useCallback(() => {
    modeRef.current = "live";
    aircraftsRef.current = liveRef.current;
    setAircrafts(liveRef.current);
    setSelectedAircraftId(
      liveRef.current.some((a) => a.id === previousSelection.current)
        ? previousSelection.current
        : null,
    );
    setMode("live");
  }, []);
  const startRecording = useCallback(() => {
    if (!enterMode("recording")) return false;
    exerciseRef.current = [];
    offsets.current.clear();
    started.current = performance.now();
    return true;
  }, [enterMode]);
  const getRecordingEntries = useCallback(
    () =>
      exerciseRef.current.map((a) => ({
        aircraft: { ...a, points: a.points.map((p) => ({ ...p })) },
        startOffset: offsets.current.get(a.id) ?? 0,
      })),
    [],
  );
  const stopRecording = useCallback(() => {
    if (modeRef.current !== "recording") return [];
    const entries = getRecordingEntries();
    exerciseRef.current = [];
    offsets.current.clear();
    restoreLive();
    return entries;
  }, [getRecordingEntries, restoreLive]);
  const startPlayback = useCallback(() => enterMode("playback"), [enterMode]);
  const stopPlayback = useCallback(() => {
    if (modeRef.current === "playback") restoreLive();
  }, [restoreLive]);
  const getRecordingElapsed = useCallback(
    () => Math.round(performance.now() - started.current),
    [],
  );

  // ======================================
  // GET AIRCRAFT
  // ======================================

  const getAircraftById = useCallback(
    (aircraftId: string): AirCraft | undefined => {
      return aircraftsRef.current.find(
        (aircraft) => aircraft.id === aircraftId,
      );
    },
    [],
  );

  const getLastPoint = useCallback(
    (aircraftId: string): Point | undefined => {
      return getAircraftById(aircraftId)?.points.at(-1);
    },
    [getAircraftById],
  );

  // ======================================
  // KIỂM TRA QUYỀN SỞ HỮU
  // ======================================

  const canEditAircraft = useCallback(
    (aircraftId: string): boolean => {
      if (!user) return false;

      const aircraft = getAircraftById(aircraftId);

      return !!aircraft && aircraft.createdBy === user.userId;
    },
    [user, getAircraftById],
  );

  // ======================================
  // XÓA AIRCRAFT LOCAL
  // ======================================

  const removeAircraftLocal = useCallback(
    (aircraftId: string, scope: Scope) => {
      const source = scope === "live" ? liveRef : exerciseRef;
      const updated = source.current.filter(
        (aircraft) => aircraft.id !== aircraftId,
      );

      commitAircrafts(updated, scope);

      if (scope === "recording") offsets.current.delete(aircraftId);
      if (modeRef.current === scope)
        setSelectedAircraftId((prev) =>
          prev === aircraftId ? (updated.at(-1)?.id ?? null) : prev,
        );
    },
    [commitAircrafts],
  );

  // ======================================
  // APPLY ACTION
  // Chỉ cập nhật state, KHÔNG gửi WebSocket
  // ======================================

  const applyAction = useCallback(
    (action: AircraftAction, scope: Scope) => {
      const source = scope === "live" ? liveRef : exerciseRef;
      const findAircraft = (id: string) =>
        source.current.find((a) => a.id === id);
      switch (action.type) {
        // ================================
        // ADD AIRCRAFT
        // ================================

        case "ADD_AIRCRAFT": {
          const aircraft = action.payload;

          if (findAircraft(aircraft.id)) return;

          const newAircraft: AirCraft = {
            ...aircraft,
            color: getAircraftColor(aircraft.id),
            points: aircraft.points.map((point) => ({
              ...point,
            })),
          };

          if (scope === "recording")
            offsets.current.set(
              aircraft.id,
              Math.round(performance.now() - started.current),
            );
          commitAircrafts([...source.current, newAircraft], scope);

          break;
        }

        // ================================
        // ADD POINT
        // ================================

        case "ADD_POINT": {
          const { aircraftId, point } = action.payload;

          const updated = source.current.map((aircraft) => {
            if (aircraft.id !== aircraftId) {
              return aircraft;
            }

            const previousPoint = aircraft.points.at(-1);

            const newPoints = [...aircraft.points, { ...point }];

            let speed = aircraft.speed ?? 0;

            if (previousPoint) {
              const distanceMeters = distance(
                turfPoint([previousPoint.lng, previousPoint.lat]),
                turfPoint([point.lng, point.lat]),
                { units: "meters" },
              );

              speed = distanceMeters / 30;
            }

            return {
              ...aircraft,
              points: newPoints,
              speed,
            };
          });

          commitAircrafts(updated, scope);

          break;
        }

        // ================================
        // UPDATE SPEED
        // ================================

        case "UPDATE_SPEED": {
          const { aircraftId, speed } = action.payload;

          const updated = source.current.map((aircraft) =>
            aircraft.id === aircraftId ? { ...aircraft, speed } : aircraft,
          );

          commitAircrafts(updated, scope);

          break;
        }

        // ================================
        // UPDATE AIRCRAFT
        // ================================

        case "UPDATE_AIRCRAFT": {
          const { aircraftId, details } = action.payload;

          const updated = source.current.map((aircraft) => {
            if (aircraft.id !== aircraftId) {
              return aircraft;
            }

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

          commitAircrafts(updated, scope);

          break;
        }

        // ================================
        // UNDO POINT
        // ================================

        case "UNDO_POINT": {
          const { aircraftId } = action.payload;

          const target = findAircraft(aircraftId);

          if (!target) return;

          const remaining = target.points.length - 1;

          // Hết điểm thì xóa luôn Tốp
          if (remaining <= 0) {
            removeAircraftLocal(aircraftId, scope);
            break;
          }

          const updated = source.current.map((aircraft) =>
            aircraft.id === aircraftId
              ? {
                  ...aircraft,
                  points: aircraft.points.slice(0, -1),
                }
              : aircraft,
          );

          commitAircrafts(updated, scope);

          break;
        }

        // ================================
        // CLEAR POINTS / REMOVE AIRCRAFT
        // ================================

        case "CLEAR_POINTS":
        case "REMOVE_AIRCRAFT": {
          removeAircraftLocal(action.payload.aircraftId, scope);

          break;
        }

        // ================================
        // SET ROUTE
        // ================================

        case "SET_ROUTE": {
          const { aircraftId, points } = action.payload;

          const updated = source.current.map((aircraft) =>
            aircraft.id === aircraftId
              ? {
                  ...aircraft,
                  points: points.map((point: Point) => ({
                    ...point,
                  })),
                }
              : aircraft,
          );

          commitAircrafts(updated, scope);

          break;
        }
      }
    },
    [commitAircrafts, removeAircraftLocal],
  );

  // ======================================
  // DISPATCH ACTION
  // Kiểm tra quyền -> gửi WS -> cập nhật local
  // ======================================

  const dispatchAction = useCallback(
    (action: AircraftAction): boolean => {
      if (modeRef.current === "playback") return false;
      const currentUser = userRef.current;

      // 1. Kiểm tra đăng nhập
      if (!currentUser) {
        console.warn("Người dùng chưa đăng nhập!");
        return false;
      }

      // 2. Kiểm tra tạo máy bay
      if (action.type === "ADD_AIRCRAFT") {
        const aircraft = action.payload;

        if (!aircraft.id.trim()) {
          console.warn("ID máy bay không hợp lệ!");
          return false;
        }

        if (getAircraftById(aircraft.id)) {
          console.warn("ID máy bay đã tồn tại!");
          return false;
        }

        if (aircraft.points.length === 0) {
          console.warn("Máy bay chưa có điểm xuất hiện!");
          return false;
        }

        action = {
          type: "ADD_AIRCRAFT",
          payload: {
            ...aircraft,
            createdBy: currentUser.userId,
            createdByUsername: currentUser.username,
            color: getAircraftColor(aircraft.id),
          },
        };
      } else {
        // 3. Kiểm tra máy bay tồn tại
        const { aircraftId } = action.payload;

        const aircraft = getAircraftById(aircraftId);

        if (!aircraft) {
          console.warn(`Không tìm thấy Tốp ${aircraftId}!`);
          return false;
        }

        // 4. Kiểm tra quyền sở hữu
        if (aircraft.createdBy !== currentUser.userId) {
          console.warn(`Bạn không có quyền chỉnh sửa Tốp ${aircraftId}!`);

          return false;
        }

        // 5. Kiểm tra điều kiện riêng
        switch (action.type) {
          case "UNDO_POINT":
          case "CLEAR_POINTS": {
            if (aircraft.points.length === 0) {
              return false;
            }

            break;
          }

          case "UPDATE_SPEED": {
            const { speed } = action.payload;

            if (!Number.isFinite(speed) || speed < 0) {
              console.warn("Vận tốc không hợp lệ!");
              return false;
            }

            break;
          }
        }
      }

      if (modeRef.current === "recording") {
        applyAction(action, "recording");
        return true;
      }
      // 6. Kiểm tra kết nối WebSocket
      if (!aircraftService.isConnected()) {
        console.warn("WebSocket chưa kết nối!");
        return false;
      }

      // 7. Gửi WebSocket
      const success = aircraftService.send(action);

      if (!success) return false;

      // 8. Cập nhật state local
      applyAction(action, "live");

      return true;
    },
    [applyAction, getAircraftById],
  );

  // ======================================
  // WEBSOCKET
  // Nhận event từ người dùng khác
  // ======================================
  useAircraftSocket({
    userId: user?.userId,
    onAction: (action) => applyAction(action, "live"),
  });
  // ======================================
  // PUBLIC API
  // ======================================

  // Thêm máy bay
  const addAircraft = useCallback(
    (aircraft: CreateAircraftInput): AirCraft | null => {
      const currentUser = userRef.current;

      if (!currentUser) {
        console.warn("Người dùng chưa đăng nhập!");
        return null;
      }

      const newAircraft: AirCraft = {
        ...aircraft,
        createdBy: currentUser.userId,
        createdByUsername: currentUser.username,
      };

      const success = dispatchAction({
        type: "ADD_AIRCRAFT",
        payload: newAircraft,
      });

      if (!success) return null;

      return getAircraftById(aircraft.id) ?? null;
    },
    [dispatchAction, getAircraftById],
  );

  // Thêm point
  const addPoint = useCallback(
    (aircraftId: string, point: Point): number => {
      const success = dispatchAction({
        type: "ADD_POINT",
        payload: {
          aircraftId,
          point,
        },
      });

      if (!success) return 0;

      return getAircraftById(aircraftId)?.points.length ?? 0;
    },
    [dispatchAction, getAircraftById],
  );

  // Cập nhật vận tốc
  const updateSpeed = useCallback(
    (aircraftId: string, speed: number) => {
      return dispatchAction({
        type: "UPDATE_SPEED",
        payload: {
          aircraftId,
          speed,
        },
      });
    },
    [dispatchAction],
  );

  // Cập nhật thông tin máy bay
  const updateAircraft = useCallback(
    (aircraftId: string, details: AirCraft) => {
      return dispatchAction({
        type: "UPDATE_AIRCRAFT",
        payload: {
          aircraftId,
          details,
        },
      });
    },
    [dispatchAction],
  );

  // Xóa máy bay
  const removeAircraft = useCallback(
    (aircraftId: string): number => {
      dispatchAction({
        type: "REMOVE_AIRCRAFT",
        payload: {
          aircraftId,
        },
      });

      return aircraftsRef.current.length;
    },
    [dispatchAction],
  );

  // Hoàn tác point
  const undoPoint = useCallback(
    (aircraftId: string): number => {
      const success = dispatchAction({
        type: "UNDO_POINT",
        payload: {
          aircraftId,
        },
      });

      if (!success) {
        return getAircraftById(aircraftId)?.points.length ?? 0;
      }

      return getAircraftById(aircraftId)?.points.length ?? 0;
    },
    [dispatchAction, getAircraftById],
  );

  // Xóa toàn bộ point
  const clearPoints = useCallback(
    (aircraftId: string) => {
      return dispatchAction({
        type: "CLEAR_POINTS",
        payload: {
          aircraftId,
        },
      });
    },
    [dispatchAction],
  );

  // Thay thế đường bay
  const setRoute = useCallback(
    (aircraftId: string, points: Point[]) => {
      return dispatchAction({
        type: "SET_ROUTE",
        payload: {
          aircraftId,
          points,
        },
      });
    },
    [dispatchAction],
  );

  return {
    mode,
    isRecording: mode === "recording",
    isPlayback: mode === "playback",
    startRecording,
    stopRecording,
    getRecordingEntries,
    getRecordingElapsed,
    startPlayback,
    stopPlayback,
    aircrafts,
    selectedAircraftId,
    aircraftSelected,

    setSelectedAircraftId,
    setAircraftSelected,

    aircraftsRef,

    getAircraftById,
    getLastPoint,
    canEditAircraft,

    addAircraft,
    addPoint,
    updateAircraft,
    updateSpeed,
    removeAircraft,
    undoPoint,
    clearPoints,
    setRoute,
  };
}
