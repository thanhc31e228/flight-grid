import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { AirCraft, Point } from "../components/MapTiler/types/map.types";

import distance from "@turf/distance";
import { point as turfPoint } from "@turf/helpers";

import { getAircraftColor } from "../utils/aircraft-color";
import { useUser } from "../context/UserContext";

import { aircraftService } from "../services/aircraft/aircraft.service";
import type { AircraftAction as ServerAction } from "../types/aircraft-event.type";

type AircraftAction =
  | ServerAction
  | { type: "REMOVE_AIRCRAFT"; payload: { aircraftId: string } }
  | { type: "UPDATE_SPEED"; payload: { aircraftId: string; speed: number } }
  | {
      type: "UPDATE_AIRCRAFT";
      payload: { aircraftId: string; details: AirCraft };
    }
  | { type: "SET_ROUTE"; payload: { aircraftId: string; points: Point[] } };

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
      const current = modeRef.current;

      if (current === next) return false;

      if (current === "recording") return false;

      // Chỉ lưu lựa chọn cũ khi rời chế độ Live
      if (current === "live") {
        previousSelection.current = selectedAircraftId;
      }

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
  const startRecording = useCallback(
    (
      initialEntries: {
        aircraft: AirCraft;
        startOffset?: number;
      }[] = [],
    ) => {
      if (!enterMode("recording")) return false;

      exerciseRef.current = initialEntries.map(({ aircraft }) => ({
        ...aircraft,
        points: aircraft.points.map((p) => ({ ...p })),
      }));

      offsets.current.clear();

      initialEntries.forEach(({ aircraft, startOffset }, index) => {
        offsets.current.set(aircraft.id, index === 0 ? 0 : (startOffset ?? 0));
      });

      started.current = performance.now();

      commitAircrafts(exerciseRef.current, "recording");

      return true;
    },
    [enterMode, commitAircrafts],
  );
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

    modeRef.current = "playback";

    aircraftsRef.current = [];
    setAircrafts([]);
    setSelectedAircraftId(null);

    setMode("playback");

    return entries;
  }, [getRecordingEntries]);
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

          if (scope === "recording") {
            const isFirstAircraft = source.current.length === 0;

            offsets.current.set(
              aircraft.id,
              isFirstAircraft
                ? 0
                : Math.round(performance.now() - started.current),
            );
          }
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
        case "DELETE_AIRCRAFT":
        case "REMOVE_AIRCRAFT": {
          removeAircraftLocal(action.payload.aircraftId, scope);

          break;
        }

        case "DELETE_POINT": {
          const { aircraftId, pointIndex } = action.payload;
          commitAircrafts(
            source.current.map((a) =>
              a.id === aircraftId
                ? { ...a, points: a.points.filter((_, i) => i !== pointIndex) }
                : a,
            ),
            scope,
          );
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
    async (action: AircraftAction): Promise<boolean> => {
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
      // Live: REST is authoritative. Never apply delta events locally.
      try {
        switch (action.type) {
          case "ADD_AIRCRAFT":
            await aircraftService.addAircraft(action.payload);
            break;
          case "ADD_POINT":
            await aircraftService.addPoint(
              action.payload.aircraftId,
              action.payload.point,
            );
            break;
          case "UNDO_POINT":
            await aircraftService.undoPoint(action.payload.aircraftId);
            break;
          case "DELETE_POINT":
            await aircraftService.deletePoint(
              action.payload.aircraftId,
              action.payload.pointIndex,
            );
            break;
          case "CLEAR_POINTS":
            await aircraftService.clearPoints(action.payload.aircraftId);
            break;
          case "REMOVE_AIRCRAFT":
          case "DELETE_AIRCRAFT":
            await aircraftService.deleteAircraft(action.payload.aircraftId);
            break;
          case "UPDATE_SPEED": {
            await aircraftService.updateSpeed(
              action.payload.aircraftId,
              action.payload.speed,
            );

            break;
          }
          default:
            throw new Error(
              "Backend chưa hỗ trợ thao tác này trong chế độ live",
            );
        }
        return true;
      } catch (error) {
        console.error("[AIRCRAFT CRUD]", error);
        throw error;
      }
    },
    [applyAction, getAircraftById],
  );

  // Refresh snapshots instead of applying non-idempotent delta events.
  const refreshRef = useRef<() => Promise<void>>(async () => {});
  const userId = user?.userId;
  useEffect(() => {
    let active = true;
    let dirty = false;
    let pending: Promise<void> | null = null;
    commitAircrafts([], "live");
    setSelectedAircraftId(null);
    const refresh = (): Promise<void> => {
      if (!active || userId == null) return Promise.resolve();
      dirty = true;
      if (pending) return pending;
      pending = (async () => {
        while (active && dirty) {
          dirty = false;
          const data = await aircraftService.getAllAircrafts();
          if (!active) return;
          if (dirty) continue;
          commitAircrafts(data, "live");
          if (modeRef.current === "live") {
            setSelectedAircraftId((prev) =>
              data.some((a) => a.id === prev) ? prev : null,
            );
          }
        }
      })().finally(() => {
        pending = null;
      });
      return pending;
    };
    refreshRef.current = refresh;
    const sync = () => {
      void refresh().catch((error) => console.error("[AIRCRAFT SYNC]", error));
    };
    if (userId != null) {
      aircraftService.connect(sync, sync);
      sync();
    }
    return () => {
      active = false;
      refreshRef.current = async () => {};
      void aircraftService.disconnect();
    };
  }, [userId, commitAircrafts]);

  const execute = useCallback(
    async (action: AircraftAction) => {
      const scope = modeRef.current;
      const success = await dispatchAction(action);
      if (success && scope === "live") await refreshRef.current();
      return success;
    },
    [dispatchAction],
  );

  // ======================================
  // PUBLIC API
  // ======================================

  // Thêm máy bay
  const addAircraft = useCallback(
    async (aircraft: CreateAircraftInput): Promise<AirCraft | null> => {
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

      const success = await execute({
        type: "ADD_AIRCRAFT",
        payload: newAircraft,
      });

      if (!success) return null;

      return getAircraftById(aircraft.id) ?? null;
    },
    [execute, getAircraftById],
  );

  // Thêm point
  const addPoint = useCallback(
    async (aircraftId: string, point: Point): Promise<number> => {
      const success = await execute({
        type: "ADD_POINT",
        payload: {
          aircraftId,
          point,
        },
      });

      if (!success) return 0;

      return getAircraftById(aircraftId)?.points.length ?? 0;
    },
    [execute, getAircraftById],
  );

  // Cập nhật vận tốc
  const updateSpeed = useCallback(
    (aircraftId: string, speed: number) => {
      return execute({
        type: "UPDATE_SPEED",
        payload: {
          aircraftId,
          speed,
        },
      });
    },
    [execute],
  );

  // Cập nhật thông tin máy bay
  const updateAircraft = useCallback(
    (aircraftId: string, details: AirCraft) => {
      return execute({
        type: "UPDATE_AIRCRAFT",
        payload: {
          aircraftId,
          details,
        },
      });
    },
    [execute],
  );

  // Xóa máy bay
  const removeAircraft = useCallback(
    async (aircraftId: string): Promise<number> => {
      await execute({
        type: "REMOVE_AIRCRAFT",
        payload: {
          aircraftId,
        },
      });

      return aircraftsRef.current.length;
    },
    [execute],
  );

  // Hoàn tác point
  const undoPoint = useCallback(
    async (aircraftId: string): Promise<number> => {
      const success = await execute({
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
    [execute, getAircraftById],
  );

  // Xóa toàn bộ point
  const clearPoints = useCallback(
    (aircraftId: string) => {
      return execute({
        type: "CLEAR_POINTS",
        payload: {
          aircraftId,
        },
      });
    },
    [execute],
  );

  // Thay thế đường bay
  const setRoute = useCallback(
    (aircraftId: string, points: Point[]) => {
      return execute({
        type: "SET_ROUTE",
        payload: {
          aircraftId,
          points,
        },
      });
    },
    [execute],
  );

  const deletePoint = useCallback(
    (aircraftId: string, pointIndex: number) => {
      return execute({
        type: "DELETE_POINT",
        payload: { aircraftId, pointIndex },
      });
    },
    [execute],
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
    deletePoint,
    setRoute,
  };
}
