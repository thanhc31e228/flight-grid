import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { AirCraft, Point } from "../components/MapTiler/types/map.types";

import { getAircraftColor } from "../utils/aircraft-color";
import { useUser } from "../context/UserContext";

import { aircraftService } from "../services/aircraft/aircraft.service";
import type { AircraftAction as ServerAction } from "../types/aircraft-event.type";
import { AircraftStatus } from "../types/aircraft.type";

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

export function useAircrafts() {
  const { user } = useUser();

  // ======================================
  // STATE
  // ======================================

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

  const commitAircrafts = useCallback((updated: AirCraft[]) => {
    aircraftsRef.current = updated;
    setAircrafts(updated);
  }, []);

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

  // ======================================
  // DISPATCH ACTION
  // Kiểm tra quyền -> gửi WS -> cập nhật local
  // ======================================

  const dispatchAction = useCallback(
    async (action: AircraftAction): Promise<boolean> => {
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
          case "UNDO_POINT": {
            if (aircraft.status === "LOST") {
              return false;
            }
            break;
          }
          case "UPDATE_AIRCRAFT_STATUS":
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

      // Live: REST is authoritative. Never apply delta events locally.
      try {
        switch (action.type) {
          case "ADD_AIRCRAFT":
            await aircraftService.addAircraft(action.payload);
            break;
          case "ADD_POINT":
            const aircraft = getAircraftById(action.payload.aircraftId);
            if (!aircraft || aircraft.status === "LOST") break;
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
          case "UPDATE_AIRCRAFT_STATUS": {
            await aircraftService.updateStatus(
              action.payload.aircraftId,
              action.payload.status,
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
    [getAircraftById],
  );

  // Refresh snapshots instead of applying non-idempotent delta events.
  const refreshRef = useRef<() => Promise<void>>(async () => {});

  const userId = user?.userId;

  useEffect(() => {
    let active = true;
    let dirty = false;
    let pending: Promise<void> | null = null;

    commitAircrafts([]);
    setSelectedAircraftId(null);

    const refresh = (): Promise<void> => {
      if (!active || userId == null) {
        return Promise.resolve();
      }

      dirty = true;

      if (pending) return pending;

      pending = (async () => {
        while (active && dirty) {
          dirty = false;

          const data = await aircraftService.getAllAircrafts();

          if (!active) return;
          if (dirty) continue;

          commitAircrafts(data);

          setSelectedAircraftId((prev) =>
            data.some((a) => a.id === prev) ? prev : null,
          );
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
      const success = await dispatchAction(action);

      if (success) {
        await refreshRef.current();
      }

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
  // Cập nhật trạng thái mất dấu / bắt lại dấu
  const updateStatus = useCallback(
    (aircraftId: string, status: AircraftStatus): Promise<boolean> => {
      return execute({
        type: "UPDATE_AIRCRAFT_STATUS",

        payload: {
          aircraftId,
          status,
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
    aircrafts,
    aircraftsRef,

    selectedAircraftId,
    aircraftSelected,

    setSelectedAircraftId,
    setAircraftSelected,

    getAircraftById,
    getLastPoint,
    canEditAircraft,
    updateStatus,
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
