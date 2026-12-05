import { createPortal } from "react-dom";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from "react";

import distance from "@turf/distance";
import { point as turfPoint } from "@turf/helpers";
import AircraftInfoPanel from "./AircraftInfoPanel";
import { type Map as MapLibreMap, type MapLayerMouseEvent } from "maplibre-gl";

import { smoothLine } from "../MapTiler/utils/smooth-line";

import type { AirCraft, Point } from "../MapTiler/types/map.types";

import type {
  AircraftFrame,
  ExerciseEntry,
  PlaybackController,
  PlaybackState,
} from "../MapTiler/playback/playback.types";
import {
  clearPlaybackAircraft,
  clearPlaybackTrail,
  updatePlaybackFrames,
  buildPlaybackWaypoints,
} from "../MapTiler/playback/playback.layers";
import { createExercisePlayback } from "../MapTiler/playback/exercise.playback";
import {
  formatClock,
  msToMinutes,
  PLAYBACK_SEGMENT_DURATION,
  resolveStartOffsets,
} from "../MapTiler/playback/playback.utils";
import {
  createExerciseId,
  defaultExerciseName,
  formatExerciseDate,
  loadExercises,
  saveExercises,
  type SavedExercise,
} from "../MapTiler/playback/exercise.storage";
import { useExerciseContext } from "../../context/ExerciseContext";
import { useAppMode } from "../AppModeContext";
import type { ExerciseEvent } from "../../types/exercise-event.type";
import { exerciseService } from "../../services/exercise/exercise.service";
import { speechService } from "../../services/speech.service";
import { buildPointAnnouncement } from "../../services/exercise/point-announcement";

// ======================================
// TYPES
// ======================================

type ExercisePanelProps = {
  // Ref giữ map instance của MapView (đọc mapRef.current như cũ)
  mapRef: RefObject<MapLibreMap | null>;
  // Map đã load xong và đã khởi tạo layer chưa
  mapReady: boolean;
  // Danh sách máy bay hiện có trên bản đồ (từ MapView)
  aircraftList?: AirCraft[]; // Tương thích với MapTiler cũ; không dùng dữ liệu Live.
};

type PanelView = "list" | "detail";

// ======================================
// CONFIG
// ======================================

const STATUS_LABEL: Record<PlaybackState["status"], string> = {
  idle: "Sẵn sàng",
  playing: "Đang chạy",
  paused: "Tạm dừng",
  completed: "Hoàn thành",
};

// Các file âm thanh cần tải trước
const SPEECH_FILES = [
  "top",
  "xuat-hien-top",
  "silence",
  ..."0123456789".split(""),
];
const EMPTY_ENTRIES: ExerciseEntry[] = [];
function normalizeExerciseEntries(entries: ExerciseEntry[]): ExerciseEntry[] {
  return entries.map((entry, index) => {
    if (index === 0) {
      return {
        ...entry,
        startOffset: 0,
        appearAfter: undefined,
      };
    }

    return {
      ...entry,
      startOffset: Math.max(0, Number(entry.startOffset) || 0),
    };
  });
}
// Thời điểm (ms) máy bay tới point i, tính từ lúc chạy bài tập
function getPointElapsedMs(pointIndex: number, startOffset = 0): number {
  return startOffset + pointIndex * PLAYBACK_SEGMENT_DURATION;
}

// ms -> số phút dạng "00", "01", "02"...
function formatElapsedMinutes(elapsedMs: number): string {
  const minutes = Math.floor(Math.max(0, elapsedMs) / 60_000);
  return String(minutes).padStart(2, "0");
}
// Keep manually edited scheduling when recording updates aircraft geometry.
function mergeRecordedEntries(
  previous: ExerciseEntry[],
  captured: ExerciseEntry[],
): ExerciseEntry[] {
  const byId = new Map(
    previous.map((entry) => [String(entry.aircraft.id), entry]),
  );

  const ids = new Set(captured.map((entry) => String(entry.aircraft.id)));

  const starts = new Map(
    resolveStartOffsets(
      normalizeExerciseEntries(previous),
      PLAYBACK_SEGMENT_DURATION,
    ).map((entry) => [String(entry.aircraft.id), entry.startOffset ?? 0]),
  );

  const merged = captured.map((entry) => {
    const old = byId.get(String(entry.aircraft.id));

    if (!old) {
      return {
        ...entry,
        startOffset: entry.startOffset ?? 0,
      };
    }

    const result: ExerciseEntry = {
      ...entry,

      // Cập nhật dữ liệu máy bay và đường bay
      aircraft: entry.aircraft,
      path: entry.path,

      // Luôn ưu tiên thời gian đã thiết lập trên UI
      startOffset: old.startOffset ?? 0,
      appearAfter: old.appearAfter,
    };

    if (result.appearAfter && !ids.has(String(result.appearAfter.aircraftId))) {
      return {
        ...result,
        appearAfter: undefined,
        startOffset: starts.get(String(entry.aircraft.id)) ?? 0,
      };
    }

    return result;
  });

  return normalizeExerciseEntries(merged);
}
function formatAppearanceOffset(ms: number): string {
  const totalSeconds = Math.max(0, Math.round(ms / 1000));

  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  if (totalSeconds === 0) {
    return "Xuất hiện ngay khi bắt đầu";
  }

  return `Xuất hiện sau ${minutes} phút ${seconds} giây`;
}
function canReference(
  entries: ExerciseEntry[],
  id: string,
  target: string,
): boolean {
  const visited = new Set([id]);
  let current: string | undefined = target;
  while (current !== undefined) {
    if (visited.has(current)) return false;
    visited.add(current);
    current = entries.find((e) => String(e.aircraft.id) === current)
      ?.appearAfter?.aircraftId;
  }
  return true;
}

const formatPlaybackTime = (milliseconds: number) => {
  const totalSeconds = Math.floor(milliseconds / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes.toString().padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`;
};

// Đọc 1 điểm mới, dùng chung cho máy phát và máy nhận
// Đọc 1 điểm mới, dùng chung cho máy phát và máy nhận
// Đọc 1 điểm mới, dùng chung cho máy phát và máy nhận
function announcePoint(
  aircraft: Pick<AirCraft, "id" | "name" | "aircraftCode" | "altitude">,
  point: Point,
  pointIndex: number,
  elapsedMs: number,
) {
  const audioFiles = buildPointAnnouncement({
    name: aircraft.name || aircraft.id,
    coordinateGridId: point.coordinateGridId,
    aircraftCode: aircraft.aircraftCode,
    altitude: aircraft.altitude,
    pointIndex,
    elapsedMinutes: formatElapsedMinutes(elapsedMs),
  });

  if (audioFiles.length === 0) return;

  console.debug("[ANNOUNCE POINT]", {
    aircraftId: aircraft.id,
    pointIndex,
    elapsedMs,
    audioFiles,
  });

  void speechService
    .enqueue(audioFiles, {
      speed: 1,
      gap: 0,
      pause: 1,
    })
    .catch((error) => {
      console.error("[ANNOUNCE POINT ERROR]", {
        aircraftId: aircraft.id,
        pointIndex,
        error,
      });
    });
}

// ======================================
// EXERCISE PANEL
// ======================================

export default function ExercisePanel({
  mapRef,
  mapReady,
}: ExercisePanelProps) {
  // Playback bài tập đang mở
  const playbackRef = useRef<PlaybackController | null>(null);
  const [remoteAircrafts, setRemoteAircrafts] = useState<AirCraft[]>([]);
  const remoteSession = useRef<string | null>(null);
  const received = useRef(new Map<string, number>());
  const session = useRef<string | null>(null);
  const sent = useRef(new Map<string, number>());
  // Điểm đã đọc ở máy phát (theo từng máy bay)
  const spoken = useRef(new Map<string, number>());
  const [following, setFollowing] = useState(false);
  const hostRef = useRef(false);

  const [wsConnected, setWsConnected] = useState(false);
  const [playbackState, setPlaybackState] = useState<PlaybackState>({
    status: "idle",
    progress: 0,
    elapsedTime: 0,
    totalTime: 0,
    speedMultiplier: 1,
    aircrafts: [],
  });
  const {
    aircrafts: exerciseAircrafts,
    removeAirCraft,
    startRecording: enterRecording,
    stopRecording: exitRecording,
    getRecordingEntries,
    getRecordingElapsed,
    startPlayback,
    stopPlayback,
    isPlayback,
    updateStartOffset,
  } = useExerciseContext();
  const { isExerciseMode } = useAppMode();
  const [isPlaybackPanelOpen, setIsPlaybackPanelOpen] = useState(false);
  const [toolbarSlot, setToolbarSlot] = useState<HTMLElement | null>(null);
  useEffect(() => {
    setToolbarSlot(document.getElementById("exercise-toolbar-slot"));
  }, []);

  // ======================================
  // ÂM THANH: mở khóa + tải trước
  // ======================================

  useEffect(() => {
    const unlock = () => void speechService.unlock();

    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });

    // Tải trước để lần đọc đầu tiên không bị trễ
    speechService.preload(SPEECH_FILES).catch(console.error);

    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  // ======================================
  // THƯ VIỆN BÀI TẬP (localStorage)
  // ======================================

  const [exercises, setExercises] = useState<SavedExercise[]>(() =>
    loadExercises(),
  );
  const [activeId, setActiveId] = useState<string | null>(null);
  const activeIdRef = useRef(activeId);
  activeIdRef.current = activeId;
  const [view, setView] = useState<PanelView>("list");

  // Kết thúc phiên phát: báo STOP cho máy nhận và tắt loa máy mình
  const endSession = useCallback(() => {
    if (session.current && activeIdRef.current)
      exerciseService.publish({
        type: "STOP",
        sessionId: session.current,
        exerciseId: activeIdRef.current,
      });
    session.current = null;
    hostRef.current = false;
    sent.current.clear();
    spoken.current.clear();
    speechService.stop();
  }, []);

  // Mỗi lần danh sách đổi thì ghi xuống localStorage
  useEffect(() => {
    try {
      saveExercises(exercises);
    } catch (error) {
      console.error(error);
      window.alert("Khong luu duoc bai tap!");
    }
  }, [exercises]);

  const activeExercise = useMemo(
    () => exercises.find((ex) => ex.id === activeId) ?? null,
    [exercises, activeId],
  );

  const entries = useMemo(
    () => normalizeExerciseEntries(activeExercise?.entries ?? EMPTY_ENTRIES),
    [activeExercise?.entries],
  );
  const updateExercise = useCallback(
    (id: string, fn: (exercise: SavedExercise) => SavedExercise) => {
      setExercises((prev) => {
        let changed = false;
        const next = prev.map((ex) => {
          if (ex.id !== id) return ex;
          const updated = fn(ex);
          if (updated !== ex) changed = true;
          return updated;
        });
        return changed ? next : prev;
      });
    },
    [],
  );

  // ======================================
  // GHI BÀI TẬP
  // Bấm ghi -> tạo bài tập mới (danh sách rỗng).
  // Máy bay được tạo trong lúc ghi sẽ tự thêm vào danh sách.
  // Bấm dừng -> chốt danh sách.
  // ======================================

  const [recordingId, setRecordingId] = useState<string | null>(null);
  const [recElapsed, setRecElapsed] = useState(0);
  const isRecording = recordingId !== null;
  const recordingRef = useRef(isRecording);
  recordingRef.current = isRecording;

  // Nhận sự kiện từ WebSocket (máy theo dõi)
  useEffect(() => {
    if (!isExerciseMode) return;
    exerciseService.connect((event: ExerciseEvent) => {
      // Máy đang phát hoặc đang ghi thì bỏ qua sự kiện từ máy khác
      if (hostRef.current || recordingRef.current) return;
      const key = `${event.senderId}:${event.sessionId}`;

      if (event.type === "STOP") {
        if (remoteSession.current !== key) return;
        remoteSession.current = null;
        received.current.clear();
        speechService.stop(); // Máy phát dừng thì máy nhận cũng tắt tiếng
        setRemoteAircrafts([]);
        setFollowing(false);
        return;
      }

      if (event.type === "START" || remoteSession.current !== key) {
        remoteSession.current = key;
        received.current.clear();
        speechService.stop(); // Phiên mới thì bỏ tiếng của phiên cũ
        setRemoteAircrafts([]);
        setFollowing(true);
        setActiveId(null);
        setView("list");
        stopPlayback();
      }

      if (event.type !== "POINT") return;

      const { aircraft, aircraftId, point, pointIndex, elapsedMs } = event;

      if (!aircraft || !aircraftId || !point || pointIndex == null) {
        return;
      }

      if (pointIndex <= (received.current.get(aircraftId) ?? -1)) {
        return;
      }

      received.current.set(aircraftId, pointIndex);

      // Đọc theo loại point (xuất hiện / lẻ / chẵn)
      announcePoint(
        { ...aircraft, id: aircraftId },
        point,
        pointIndex,
        elapsedMs ?? 0,
      );

      // Vẫn vẽ tất cả các point trên bản đồ
      setRemoteAircrafts((prev) => {
        const old = prev.find((a) => a.id === aircraftId);

        const next: AirCraft = {
          ...aircraft,
          id: aircraftId,
          points: [...(old?.points ?? []), point],
        };

        return old
          ? prev.map((a) => (a.id === aircraftId ? next : a))
          : [...prev, next];
      });
    }, setWsConnected);

    return () => {
      endSession(); // báo STOP (nếu đang phát) + tắt tiếng
      remoteSession.current = null;
      received.current.clear();
      setRemoteAircrafts([]);
      setFollowing(false);
      setWsConnected(false);
      void exerciseService.disconnect();
    };
  }, [isExerciseMode, stopPlayback, endSession]);

  useEffect(() => {
    if (!recordingId) return;
    const id = setInterval(() => setRecElapsed(getRecordingElapsed()), 250);
    return () => clearInterval(id);
  }, [recordingId, getRecordingElapsed]);
  useEffect(() => {
    if (!recordingId) return;
    const captured = getRecordingEntries();
    updateExercise(recordingId, (ex) => ({
      ...ex,
      updatedAt: Date.now(),
      entries: mergeRecordedEntries(ex.entries, captured),
    }));
  }, [recordingId, exerciseAircrafts, getRecordingEntries, updateExercise]);
  const startRecording = () => {
    if (following || hostRef.current) return;
    if (activeExercise) {
      const initialEntries = resolveStartOffsets(
        normalizeExerciseEntries(activeExercise.entries),
        PLAYBACK_SEGMENT_DURATION,
      );

      if (!enterRecording(initialEntries)) return;

      playbackRef.current?.stop();

      if (mapRef.current) {
        clearPlaybackAircraft(mapRef.current);
        clearPlaybackTrail(mapRef.current);
      }

      setRecElapsed(0);
      setRecordingId(activeExercise.id);

      return;
    }

    // Tạo bài tập mới
    if (!enterRecording()) return;

    const now = Date.now();

    const exercise: SavedExercise = {
      id: createExerciseId(),
      name: defaultExerciseName(now),
      createdAt: now,
      updatedAt: now,
      entries: [],
    };

    setExercises((prev) => [exercise, ...prev]);

    setActiveId(exercise.id);
    setView("detail");
    setRecElapsed(0);
    setRecordingId(exercise.id);
  };
  const stopRecording = () => {
    if (!recordingId) return;
    const captured = exitRecording();
    updateExercise(recordingId, (ex) => ({
      ...ex,
      updatedAt: Date.now(),
      entries: mergeRecordedEntries(ex.entries, captured),
    }));
    setRecordingId(null);
  };

  // ======================================
  // THAO TÁC TRÊN BÀI TẬP
  // ======================================

  const createNew = () => {
    if (hostRef.current || following) return;
    setActiveId(null);
    setView("detail");
  };
  const openExercise = (id: string) => {
    const exercise = exercises.find((ex) => ex.id === id);

    if (!exercise || isRecording || following || hostRef.current) return;

    playbackRef.current?.stop();
    stopPlayback();

    if (mapRef.current) {
      clearPlaybackAircraft(mapRef.current);
      clearPlaybackTrail(mapRef.current);
    }

    setSelectedPlaybackId(null);
    setActiveId(id);
    setView("detail");
    setRecElapsed(0);
  };

  const openList = () => {
    if (isRecording || following) return;

    // Đang phát thì báo STOP cho máy nhận và tắt tiếng máy mình
    endSession();
    setFollowing(false);

    playbackRef.current?.stop();

    const map = mapRef.current;

    if (map) {
      clearPlaybackAircraft(map);
      clearPlaybackTrail(map);
    }

    stopPlayback();

    setActiveId(null);
    setView("list");
  };

  const deleteExercise = (exercise: SavedExercise) => {
    if (!window.confirm(`Xóa bài tập "${exercise.name}"?`)) return;
    setExercises((prev) => prev.filter((ex) => ex.id !== exercise.id));
    if (activeId === exercise.id) setActiveId(null);
  };

  const renameExercise = (name: string) => {
    if (!activeExercise || following || hostRef.current) return;
    const trimmed = name.trim();
    const now = Date.now();
    updateExercise(activeExercise.id, (ex) =>
      trimmed && trimmed !== ex.name
        ? { ...ex, name: trimmed, updatedAt: now }
        : ex,
    );
  };

  const updateEntry = (
    aircraftId: string,
    patch: Partial<Omit<ExerciseEntry, "aircraft">>,
  ) => {
    if (!activeExercise || following || hostRef.current) return;

    if (String(activeExercise.entries[0]?.aircraft.id) === aircraftId) {
      return;
    }
    if (isRecording && patch.startOffset !== undefined) {
      updateStartOffset(aircraftId, patch.startOffset);
    }
    const now = Date.now();
    updateExercise(activeExercise.id, (ex) => ({
      ...ex,
      updatedAt: now,
      entries: ex.entries.map((e: ExerciseEntry) =>
        String(e.aircraft.id) === aircraftId ? { ...e, ...patch } : e,
      ),
    }));
  };

  // Xóa 1 máy bay khỏi bài tập (không xóa trên bản đồ)
  const removeAircraft = (aircraftId: string, label: string) => {
    if (!activeExercise || following || hostRef.current) return;
    if (!window.confirm(`Xóa "${label}" khỏi bài tập?`)) return;

    // Đang ghi thì không cho tự thêm lại máy bay này

    const now = Date.now();
    updateExercise(activeExercise.id, (ex) => ({
      ...ex,
      updatedAt: now,
      entries: ex.entries
        .filter((e: ExerciseEntry) => String(e.aircraft.id) !== aircraftId)
        .map((e: ExerciseEntry) =>
          // Máy bay đang xuất hiện "sau máy bay vừa xóa" -> chuyển về giờ cố định, giữ nguyên thời điểm hiện tại
          e.appearAfter && String(e.appearAfter.aircraftId) === aircraftId
            ? {
                ...e,
                appearAfter: undefined,
                startOffset:
                  resolvedStarts.get(String(e.aircraft.id)) ??
                  e.startOffset ??
                  0,
              }
            : e,
        ),
    }));
    if (isRecording) removeAirCraft(aircraftId);
  };

  // Thời điểm xuất hiện thật sự (ms) của từng máy bay, dùng để hiển thị
  const resolvedStarts = useMemo(
    () =>
      new Map(
        resolveStartOffsets(entries, PLAYBACK_SEGMENT_DURATION).map((e) => [
          String(e.aircraft.id),
          e.startOffset ?? 0,
        ]),
      ),
    [entries],
  );

  // ======================================
  // AIRCRAFT PLAYBACK - CHỈ PHÁT MÁY BAY TRONG BÀI TẬP ĐANG MỞ
  // Tất cả máy bay chạy trong cùng một timeline.
  // Mỗi máy bay có path riêng, startOffset riêng.
  // ======================================

  const playbackEntries = useMemo<ExerciseEntry[]>(() => {
    const resolvedEntries = resolveStartOffsets(
      entries,
      PLAYBACK_SEGMENT_DURATION,
    );

    return resolvedEntries
      .filter((entry) => entry.aircraft.points.length > 0)
      .map((entry) => {
        const coordinates = entry.aircraft.points.map(
          (point): [number, number] => [point.lng, point.lat],
        );

        return {
          ...entry,

          // Sử dụng thời gian đã tính toán từ thiết lập
          startOffset: entry.startOffset ?? 0,

          // Đã resolve nên không cần tính lại quan hệ
          appearAfter: undefined,

          path: smoothLine(coordinates, 1.0, 24),
        };
      });
  }, [entries]);

  const [selectedPlaybackId, setSelectedPlaybackId] = useState<string | null>(
    null,
  );
  const selectedPlaybackAircraft = following
    ? (remoteAircrafts.find(
        (aircraft) => String(aircraft.id) === selectedPlaybackId,
      ) ?? null)
    : (playbackEntries.find(
        ({ aircraft }) => String(aircraft.id) === selectedPlaybackId,
      )?.aircraft ?? null);
  const selectedProgress = playbackState.aircrafts.find(
    (frame) => frame.id === selectedPlaybackId,
  );

  const displayedAircraft = useMemo(() => {
    if (!selectedPlaybackAircraft) return null;

    // Máy nhận bài tập qua WebSocket
    if (following) {
      return selectedPlaybackAircraft;
    }

    if (!selectedProgress) return null;

    const points = selectedPlaybackAircraft.points;

    const index = Math.min(
      selectedProgress.currentPointIndex,
      points.length - 2,
    );

    const speed =
      selectedProgress.status === "flying" && index >= 0
        ? distance(
            turfPoint([points[index].lng, points[index].lat]),
            turfPoint([points[index + 1].lng, points[index + 1].lat]),
            { units: "meters" },
          ) /
          (PLAYBACK_SEGMENT_DURATION / 1000)
        : 0;

    return {
      ...selectedPlaybackAircraft,
      speed,
    };
  }, [selectedPlaybackAircraft, selectedProgress, following]);

  useEffect(() => {
    if (!isPlayback && !following) {
      setSelectedPlaybackId(null);
    }
  }, [isPlayback, following]);

  useEffect(() => {
    const map = mapRef.current;

    if (!map || !mapReady || !isExerciseMode || (!isPlayback && !following)) {
      return;
    }

    const layers = ["aircraft-playback-layer", "playback-points-layer"].filter(
      (id) => !!map.getLayer(id),
    );

    const handleClick = (event: MapLayerMouseEvent) => {
      const properties = event.features?.[0]?.properties;

      const id = properties?.aircraftId ?? properties?.id;

      if (id != null) {
        setSelectedPlaybackId(String(id));
      }
    };

    for (const layer of layers) {
      map.on("click", layer, handleClick);
    }

    return () => {
      for (const layer of layers) {
        map.off("click", layer, handleClick);
      }
    };
  }, [mapRef, mapReady, isPlayback, isExerciseMode, following]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    playbackRef.current?.stop();
    playbackRef.current = null;

    clearPlaybackAircraft(map);
    clearPlaybackTrail(map);

    if (
      !isExerciseMode ||
      isRecording ||
      following ||
      playbackEntries.length === 0
    ) {
      setPlaybackState({
        status: "idle",
        progress: 0,
        elapsedTime: 0,
        totalTime: 0,
        speedMultiplier: 1,
        aircrafts: [],
      });

      return;
    }
    // Map lưu toàn bộ thông tin aircraft để tạo label đầu tốp
    const aircraftsById = new Map<string, AirCraft>(
      playbackEntries.map(({ aircraft }) => [String(aircraft.id), aircraft]),
    );

    const waypoints = buildPlaybackWaypoints(playbackEntries);

    const controller = createExercisePlayback(playbackEntries, {
      segmentDuration: PLAYBACK_SEGMENT_DURATION,
      speedMultiplier: 1,

      onFrame: (frames) => {
        updatePlaybackFrames(map, frames, waypoints, aircraftsById);
      },

      onStateChange: (state) => {
        setPlaybackState(state);

        // Chỉ xử lý khi máy này là máy phát
        if (!hostRef.current || !session.current || !activeId) {
          return;
        }

        if (state.status !== "playing" && state.status !== "completed") {
          return;
        }

        const canPublish = exerciseService.isConnected();

        for (const entry of playbackEntries) {
          const { points, ...aircraft } = entry.aircraft;

          const startOffset = entry.startOffset ?? 0;

          const elapsed = state.elapsedTime - startOffset;

          if (elapsed < 0 || points.length === 0) {
            continue;
          }

          // Point mới nhất máy bay đã tới
          const reached = Math.min(
            points.length - 1,
            Math.floor(elapsed / PLAYBACK_SEGMENT_DURATION),
          );

          // ======================================
          // PHÁT ÂM THANH TẠI MÁY PHÁT
          // ======================================

          // PHÁT ÂM THANH TẠI MÁY PHÁT
          const lastSpoken = spoken.current.get(aircraft.id) ?? -1;

          for (let i = lastSpoken + 1; i <= reached; i++) {
            announcePoint(
              aircraft,
              points[i],
              i,
              getPointElapsedMs(i, startOffset),
            );

            spoken.current.set(aircraft.id, i);
          }

          // GỬI POINT QUA WEBSOCKET
          if (!canPublish) continue;

          const lastSent = sent.current.get(aircraft.id) ?? -1;

          for (let i = lastSent + 1; i <= reached; i++) {
            const published = exerciseService.publish({
              type: "POINT",
              sessionId: session.current,
              exerciseId: activeId,
              aircraftId: aircraft.id,
              aircraft,
              point: points[i], // giữ nguyên point gốc, không ghi đè appearanceTime
              pointIndex: i,
              elapsedMs: getPointElapsedMs(i, startOffset),
            });

            if (!published) break;

            sent.current.set(aircraft.id, i);
          }
        }
      },
    });

    playbackRef.current = controller;
    setPlaybackState(controller.getState());

    return () => {
      controller.stop();

      if (playbackRef.current === controller) {
        playbackRef.current = null;
      }

      if (mapRef.current === map) {
        clearPlaybackAircraft(map);
        clearPlaybackTrail(map);
      }
    };
  }, [
    mapRef,
    mapReady,
    playbackEntries,
    isRecording,
    isExerciseMode,
    following,
    activeId,
  ]);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !isExerciseMode || !following) return;
    const entries: ExerciseEntry[] = remoteAircrafts.map((aircraft) => ({
      aircraft,
      startOffset: 0,
      path: aircraft.points.map((p) => [p.lng, p.lat] as [number, number]),
    }));
    const frames = remoteAircrafts.flatMap((aircraft) => {
      const point = aircraft.points.at(-1);
      if (!point) return [];
      const previous = aircraft.points.at(-2);
      const bearing = previous
        ? (Math.atan2(
            (point.lng - previous.lng) * Math.cos((point.lat * Math.PI) / 180),
            point.lat - previous.lat,
          ) *
            180) /
          Math.PI
        : 0;
      return [
        {
          id: aircraft.id,
          color: aircraft.color ?? "red",
          status: "flying",
          visible: true,
          position: point,
          bearing,
          currentPointIndex: aircraft.points.length - 1,
          trail: aircraft.points.map((p) => [p.lng, p.lat]),
          progress: 0,
        } as AircraftFrame,
      ];
    });
    updatePlaybackFrames(
      map,
      frames,
      buildPlaybackWaypoints(entries),
      new Map(remoteAircrafts.map((a) => [a.id, a])),
    );
    return () => {
      clearPlaybackAircraft(map);
      clearPlaybackTrail(map);
    };
  }, [mapRef, mapReady, isExerciseMode, following, remoteAircrafts]);
  useEffect(() => {
    if (isExerciseMode) return;
    stopPlayback();
    setSelectedPlaybackId(null);
  }, [isExerciseMode, stopPlayback]);

  // ======================================
  // RENDER
  // ======================================

  const playbackAircraftCount = playbackState.aircrafts.length;

  const flyingCount = playbackState.aircrafts.filter(
    (aircraft) => aircraft.status === "flying",
  ).length;

  const waitingCount = playbackState.aircrafts.filter(
    (aircraft) => aircraft.status === "waiting",
  ).length;

  const completedCount = playbackState.aircrafts.filter(
    (aircraft) => aircraft.status === "completed",
  ).length;

  const hasPlaybackRoute = entries.some(
    (entry: ExerciseEntry) => entry.aircraft.points.length >= 1,
  );

  // ===== SEEK TRÊN THANH PROGRESS =====
  const progressBarRef = useRef<HTMLDivElement>(null);
  const scrubbingRef = useRef(false);
  // null = không kéo; số = vị trí đang kéo (0..1)
  const [scrubProgress, setScrubProgress] = useState<number | null>(null);

  useEffect(() => {
    scrubbingRef.current = false;
    setScrubProgress(null);
  }, [activeId, isExerciseMode, isRecording]);

  const canSeek =
    !following &&
    !hostRef.current &&
    hasPlaybackRoute &&
    !isRecording &&
    playbackAircraftCount > 0 &&
    playbackState.totalTime > 0;

  const displayProgress = Math.max(
    0,
    Math.min(1, scrubProgress ?? playbackState.progress),
  );

  const ratioFromClientX = (clientX: number) => {
    const el = progressBarRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0) return 0;
    return Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
  };

  const seekTo = (ratio: number) => {
    if (following || hostRef.current || isRecording || !startPlayback()) return;
    playbackRef.current?.seekTo(ratio);
  };

  const handleScrubStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canSeek) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    scrubbingRef.current = true;
    setScrubProgress(ratioFromClientX(e.clientX));
  };

  const handleScrubMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!scrubbingRef.current) return;
    setScrubProgress(ratioFromClientX(e.clientX));
  };

  const handleScrubEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!scrubbingRef.current) return;
    scrubbingRef.current = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (e.type !== "pointercancel") seekTo(ratioFromClientX(e.clientX));
    setScrubProgress(null);
  };

  // Bàn phím: ← → tua 5 giây, Home/End về đầu/cuối
  const handleScrubKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!canSeek) return;
    const total = playbackState.totalTime;
    const step = 5000 / total;
    let next: number | null = null;

    if (e.key === "ArrowRight") next = playbackState.progress + step;
    else if (e.key === "ArrowLeft") next = playbackState.progress - step;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = 1;

    if (next === null) return;
    e.preventDefault();
    seekTo(Math.min(1, Math.max(0, next)));
  };
  const beginSession = () => {
    if (!activeId) return false;
    session.current = createExerciseId();
    sent.current.clear();
    spoken.current.clear(); // phiên mới thì đọc lại từ đầu
    speechService.stop(); // bỏ tiếng của lần phát trước (replay)
    hostRef.current = true;
    exerciseService.publish({
      type: "START",
      sessionId: session.current,
      exerciseId: activeId,
    });
    return true;
  };
  const handlePlay = () => {
    if (following || isRecording || !activeExercise || !startPlayback()) return;
    const controller = playbackRef.current;
    if (!controller || controller.getState().status === "playing") return;
    if (controller.getState().status === "paused" && hostRef.current)
      controller.resume();
    else if (beginSession()) controller.play();
  };
  const handlePause = () => {
    if (!following) playbackRef.current?.pause();
  };
  const handleStop = () => {
    if (following) return;

    // Báo STOP cho máy nhận, tắt tiếng máy mình, reset trạng thái phiên
    endSession();

    playbackRef.current?.stop();
    stopPlayback();
    if (mapRef.current) {
      clearPlaybackAircraft(mapRef.current);
      clearPlaybackTrail(mapRef.current);
    }
  };
  const handleReplay = () => {
    if (following || isRecording || !activeExercise || !startPlayback()) return;
    if (beginSession()) playbackRef.current?.replay();
  };
  const handleChangeSpeed = (speed: number) => {
    if (!following && !isRecording) playbackRef.current?.setSpeed(speed);
  };

  const content = (
    <>
      {/* ======================================
    PLAYBACK TOGGLE BUTTON
====================================== */}

      <button
        type="button"
        onClick={() => {
          setIsPlaybackPanelOpen((prev) => !prev);
        }}
        aria-expanded={isPlaybackPanelOpen}
        className="pointer-events-auto flex h-8 items-center gap-2 rounded-md border border-gray-300 bg-white px-3 hover:bg-gray-50"
      >
        <span className="text-xs font-semibold text-slate-700">Bài tập</span>

        <span className="text-xs text-slate-500">
          {isPlaybackPanelOpen ? "▲" : "▼"}
        </span>
      </button>

      {/* ======================================
    PLAYBACK PANEL
====================================== */}
      {isPlaybackPanelOpen && (
        <div className="custom-scrollbar pointer-events-auto absolute left-0 top-full z-30 mt-1 flex max-h-[calc(100dvh-100px)] w-[360px] max-w-[85vw] flex-col gap-3 overflow-y-auto rounded-md border border-gray-300 bg-white p-3">
          {/* ===================== DANH SÁCH BÀI TẬP ĐÃ LƯU ===================== */}
          {following && (
            <div className="rounded bg-slate-50 p-2 text-xs">
              Đang theo dõi bài tập · {remoteAircrafts.length} máy bay
            </div>
          )}
          {!following && view === "list" && (
            <>
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                    Bài tập đã lưu
                  </div>

                  <div className="truncate text-sm font-semibold text-slate-800">
                    {exercises.length} bài tập
                  </div>
                </div>

                <button
                  type="button"
                  onClick={createNew}
                  className="shrink-0 rounded bg-gray-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-gray-800"
                >
                  + Tạo bài tập mới
                </button>
              </div>

              {exercises.length === 0 ? (
                <p className="rounded bg-slate-50 p-2 text-xs text-slate-500">
                  Chưa có bài tập nào. Bấm “Tạo bài tập mới”, ghi lại rồi bài
                  tập sẽ được lưu ở đây.
                </p>
              ) : (
                <div className="flex flex-col gap-1">
                  {exercises.map((exercise) => (
                    <div
                      key={exercise.id}
                      className="flex items-center gap-1.5 rounded bg-slate-50 p-1.5"
                    >
                      <button
                        type="button"
                        onClick={() => openExercise(exercise.id)}
                        className="min-w-0 flex-1 rounded px-1 py-0.5 text-left hover:bg-slate-100"
                      >
                        <div className="truncate text-xs font-medium text-slate-800">
                          {exercise.name}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {exercise.entries.length} máy bay ·{" "}
                          {formatExerciseDate(exercise.updatedAt)}
                        </div>
                      </button>

                      <button
                        type="button"
                        aria-label={`Xóa bài tập ${exercise.name}`}
                        title="Xóa bài tập"
                        onClick={() => deleteExercise(exercise)}
                        className="shrink-0 rounded px-1.5 py-0.5 text-xs text-slate-400 hover:bg-red-50 hover:text-red-600"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {/* ===================== CHI TIẾT BÀI TẬP ===================== */}
          {!following && view === "detail" && (
            <>
              {/* Header */}
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={isRecording}
                  onClick={openList}
                  className="rounded px-1.5 py-0.5 text-xs text-slate-600 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  ← Danh sách
                </button>

                <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                  {STATUS_LABEL[playbackState.status]}
                </span>
              </div>

              {activeExercise ? (
                <input
                  key={`${activeExercise.id}:${activeExercise.name}`}
                  type="text"
                  aria-label="Tên bài tập"
                  readOnly={following || playbackState.status !== "idle"}
                  defaultValue={activeExercise.name}
                  onBlur={(e) => renameExercise(e.target.value)}
                  className="w-full rounded border border-transparent px-1.5 py-0.5 text-sm font-semibold text-slate-800 outline-none hover:border-slate-200 focus:border-blue-400"
                />
              ) : (
                <div className="px-1.5 text-sm font-semibold text-slate-800">
                  Bài tập mới
                </div>
              )}

              {activeExercise && !isRecording && (
                <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${wsConnected ? "bg-emerald-500" : "bg-slate-400"}`}
                  />
                  {wsConnected
                    ? following
                      ? "Đang theo dõi bài tập được chia sẻ"
                      : "WebSocket đã kết nối"
                    : "Chưa kết nối - vẫn có thể phát local"}
                </div>
              )}

              {/* ===== Ghi bài tập: bài tập mới hoặc đang ghi ===== */}

              <div className="flex flex-col gap-1.5 rounded border border-slate-200 p-2">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={
                      following ||
                      (playbackState.status !== "idle" && !isRecording)
                    }
                    onClick={isRecording ? stopRecording : startRecording}
                    className={`rounded px-3 py-1.5 text-xs font-medium text-white
    disabled:cursor-not-allowed disabled:opacity-40 ${
      isRecording
        ? "bg-slate-700 hover:bg-slate-800"
        : activeExercise
          ? "bg-blue-600 hover:bg-blue-700"
          : "bg-red-600 hover:bg-red-700"
    }`}
                  >
                    {isRecording
                      ? "Lưu bài tập"
                      : activeExercise
                        ? "Chỉnh sửa bài tập"
                        : "● Bắt đầu ghi"}
                  </button>

                  <p className="text-[11px] text-slate-500">
                    {isRecording
                      ? "Có thể thêm máy bay, chỉnh sửa đường bay và thời gian xuất hiện."
                      : activeExercise
                        ? "Bấm chỉnh sửa để thêm hoặc sửa máy bay trong bài tập."
                        : "Bấm bắt đầu ghi để tạo bài tập mới."}
                  </p>
                </div>

                <p className="text-[11px] text-slate-500">
                  {isRecording
                    ? "Máy bay bạn tạo trên bản đồ sẽ được thêm vào bài tập. Bấm “Lưu bài tập” để chốt danh sách."
                    : "Máy bay bạn tạo trên bản đồ sau khi bấm ghi sẽ được thêm vào bài tập."}
                </p>
              </div>

              {/* ===== Danh sách máy bay trong bài tập ===== */}
              {activeExercise && (
                <div className="flex flex-col gap-1.5 rounded border border-slate-200 p-2">
                  <div className="text-xs font-medium text-slate-600">
                    Máy bay trong bài tập ({entries.length})
                  </div>

                  {entries.length === 0 ? (
                    <p className="text-[11px] text-slate-500">
                      {isRecording
                        ? "Hãy tạo máy bay trên bản đồ."
                        : "Bài tập chưa có máy bay nào."}
                    </p>
                  ) : (
                    <div className="flex flex-col gap-1">
                      {entries.map((entry: ExerciseEntry, index: number) => {
                        const id = String(entry.aircraft.id);
                        const label = entry.aircraft.name ?? id;
                        return (
                          <AppearRow
                            key={id}
                            entry={entry}
                            isFirst={index === 0}
                            label={label}
                            resolvedMs={resolvedStarts.get(id) ?? 0}
                            others={entries
                              .filter(
                                (e: ExerciseEntry) =>
                                  String(e.aircraft.id) !== id &&
                                  canReference(
                                    entries,
                                    id,
                                    String(e.aircraft.id),
                                  ),
                              )
                              .map((e: ExerciseEntry) => ({
                                id: String(e.aircraft.id),
                                label: e.aircraft.name ?? String(e.aircraft.id),
                              }))}
                            onChange={(patch) => updateEntry(id, patch)}
                            disabled={
                              following ||
                              (playbackState.status !== "idle" && !isRecording)
                            }
                            onRemove={() => removeAircraft(id, label)}
                          />
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {activeExercise && (
                <>
                  {/* Aircraft status */}
                  <div className="grid grid-cols-3 gap-1.5">
                    <div className="rounded bg-gray-50 px-2 py-1 text-center">
                      <div className="text-[10px] text-gray-500">Đang bay</div>
                      <div className="text-sm font-semibold text-gray-800">
                        {flyingCount}
                      </div>
                    </div>

                    <div className="rounded bg-gray-50 px-2 py-1 text-center">
                      <div className="text-[10px] text-gray-500">Chờ</div>
                      <div className="text-sm font-semibold text-gray-800">
                        {waitingCount}
                      </div>
                    </div>

                    <div className="rounded bg-slate-100 px-2 py-1 text-center">
                      <div className="text-[10px] text-slate-500">
                        Hoàn thành
                      </div>
                      <div className="text-sm font-semibold text-slate-700">
                        {completedCount}
                      </div>
                    </div>
                  </div>

                  {/* Điều khiển qua WebSocket */}
                  <div className="grid grid-cols-4 gap-1.5">
                    <button
                      type="button"
                      disabled={following || !hasPlaybackRoute || isRecording}
                      onClick={handlePlay}
                      className="rounded bg-gray-700 py-1.5 text-xs font-medium text-white hover:bg-gray-800 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {playbackState.status === "paused" ? "Tiếp tục" : "Play"}
                    </button>

                    <button
                      type="button"
                      disabled={following || playbackState.status !== "playing"}
                      onClick={handlePause}
                      className="rounded bg-gray-700 py-1.5 text-xs font-medium text-white hover:bg-gray-800 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Pause
                    </button>

                    <button
                      type="button"
                      disabled={following || playbackState.status === "idle"}
                      onClick={handleStop}
                      className="rounded bg-gray-700 py-1.5 text-xs font-medium text-white hover:bg-gray-800 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Stop
                    </button>

                    <button
                      type="button"
                      disabled={following || !hasPlaybackRoute || isRecording}
                      onClick={handleReplay}
                      className="rounded bg-gray-700 py-1.5 text-xs font-medium text-white hover:bg-gray-800 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Replay
                    </button>
                  </div>

                  {/* Time + speed */}
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-600">
                    <span className="tabular-nums">
                      {formatPlaybackTime(playbackState.elapsedTime)}
                    </span>

                    <select
                      aria-label="Playback speed"
                      value={playbackState.speedMultiplier}
                      disabled={following || isRecording}
                      onChange={(event) =>
                        handleChangeSpeed(Number(event.target.value))
                      }
                      className="rounded border border-slate-200 bg-white px-2 py-0.5 text-xs outline-none focus:border-blue-400"
                    >
                      <option value={1}>1x</option>
                      <option value={2}>2x</option>
                      <option value={5}>5x</option>
                      <option value={10}>10x</option>
                    </select>

                    <span className="tabular-nums">
                      {formatPlaybackTime(playbackState.totalTime)}
                    </span>
                  </div>

                  {/* Progress (kéo / bấm để tua) */}
                  <div
                    ref={progressBarRef}
                    role="slider"
                    tabIndex={canSeek ? 0 : -1}
                    aria-label="Tua bài tập"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(displayProgress * 100)}
                    aria-disabled={!canSeek}
                    onPointerDown={handleScrubStart}
                    onPointerMove={handleScrubMove}
                    onPointerUp={handleScrubEnd}
                    onPointerCancel={handleScrubEnd}
                    onKeyDown={handleScrubKey}
                    className={`group relative flex h-4 w-full touch-none select-none items-center ${
                      canSeek
                        ? "cursor-pointer"
                        : "cursor-not-allowed opacity-60"
                    }`}
                  >
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                      <div
                        className={`h-full rounded-full bg-blue-600 ${
                          scrubProgress === null ? "transition-[width]" : ""
                        }`}
                        style={{ width: `${displayProgress * 100}%` }}
                      />
                    </div>

                    {/* Núm kéo */}
                    <div
                      className={`pointer-events-none absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-blue-600 bg-white shadow transition-opacity ${
                        canSeek
                          ? scrubProgress !== null
                            ? "opacity-100"
                            : "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"
                          : "opacity-0"
                      }`}
                      style={{ left: `${displayProgress * 100}%` }}
                    />
                  </div>
                </>
              )}
            </>
          )}
        </div>
      )}
    </>
  );
  return (
    <>
      {isExerciseMode && toolbarSlot && createPortal(content, toolbarSlot)}
      {isExerciseMode &&
        (isPlayback || following) &&
        displayedAircraft &&
        (following ||
          (selectedProgress && selectedProgress.status !== "waiting")) && (
          <div className="pointer-events-auto absolute bottom-20 right-12 z-[1100] max-w-[85vw]">
            <div className="mb-1 flex items-center justify-between rounded border border-gray-300 bg-white px-2 py-1 text-xs">
              <span>
                {following
                  ? "Bài tập · Đang theo dõi"
                  : selectedProgress?.status === "completed"
                    ? "Bài tập · Hoàn thành"
                    : "Bài tập · Đang bay"}
              </span>

              <button
                type="button"
                aria-label="Đóng thông tin"
                onClick={() => setSelectedPlaybackId(null)}
              >
                ✕
              </button>
            </div>

            <AircraftInfoPanel aircraft={displayedAircraft} />
          </div>
        )}
    </>
  );
}

// ======================================
// APPEAR ROW
// ======================================

type AppearRowProps = {
  entry: ExerciseEntry;
  isFirst: boolean;
  label: string;
  resolvedMs: number;
  others: { id: string; label: string }[];
  onChange: (patch: Partial<Omit<ExerciseEntry, "aircraft">>) => void;
  onRemove: () => void;
  disabled: boolean;
};

function AppearRow({
  entry,
  isFirst,
  label,
  resolvedMs,
  others,
  onChange,
  onRemove,
  disabled,
}: AppearRowProps) {
  const rule = entry.appearAfter;
  const mode = rule ? "after" : "minute";
  const [previewOffset, setPreviewOffset] = useState<number | null>(null);

  const displayOffset = isFirst
    ? 0
    : rule
      ? resolvedMs
      : (previewOffset ?? resolvedMs);
  return (
    <fieldset
      disabled={disabled}
      className="flex min-w-0 flex-col gap-1 rounded bg-slate-50 p-1.5 text-xs text-slate-700"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="min-w-0 flex-1 truncate font-medium">{label}</span>
        <span className="shrink-0 tabular-nums text-slate-500">
          {formatAppearanceOffset(displayOffset)}
        </span>
        <button
          type="button"
          aria-label={`Xóa ${label} khỏi bài tập`}
          title="Xóa khỏi bài tập"
          onClick={onRemove}
          className="shrink-0 rounded px-1.5 py-0.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
        >
          ✕
        </button>
      </div>

      <div className="flex items-center gap-1.5">
        <select
          disabled={isFirst}
          value={mode}
          onChange={(e) => {
            if (e.target.value === "after" && others.length > 0) {
              onChange({
                appearAfter: { aircraftId: others[0].id, pointIndex: 1 },
              });
            } else {
              // Về nhập tay: giữ nguyên thời điểm đang có
              onChange({ appearAfter: undefined, startOffset: resolvedMs });
            }
          }}
          className="rounded border border-slate-200 bg-white px-1 py-0.5 text-xs outline-none focus:border-blue-400"
        >
          <option value="minute">Từ phút</option>
          <option value="after" disabled={others.length === 0}>
            Sau máy bay
          </option>
        </select>

        {rule ? (
          <>
            <select
              value={rule.aircraftId}
              onChange={(e) =>
                onChange({
                  appearAfter: { ...rule, aircraftId: e.target.value },
                })
              }
              className="min-w-0 flex-1 rounded border border-slate-200 bg-white px-1 py-0.5 text-xs outline-none focus:border-blue-400"
            >
              {others.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>

            <span className="shrink-0 text-slate-500">bay</span>
            <input
              key={rule.pointIndex}
              type="number"
              min={0}
              step={1}
              defaultValue={rule.pointIndex}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  e.currentTarget.blur();
                }
              }}
              onBlur={(e) =>
                onChange({
                  appearAfter: {
                    ...rule,
                    pointIndex: Math.max(
                      0,
                      Math.floor(Number(e.target.value) || 0),
                    ),
                  },
                })
              }
              className="w-12 rounded border border-slate-200 px-1 py-0.5 text-right text-xs outline-none focus:border-blue-400"
            />
            <span className="shrink-0 text-slate-500">chặng</span>
          </>
        ) : (
          <input
            disabled={isFirst}
            key={entry.startOffset ?? 0}
            type="number"
            min={0}
            step={0.5}
            defaultValue={msToMinutes(entry.startOffset ?? 0)}
            onChange={(e) => {
              const minutes = e.currentTarget.valueAsNumber;

              if (!Number.isFinite(minutes) || minutes < 0) {
                setPreviewOffset(null);
                return;
              }

              // Cập nhật ngay thời gian hiển thị
              const offset = Math.round(minutes * 60_000);

              setPreviewOffset(offset);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                e.currentTarget.blur();
              }
            }}
            onBlur={(e) => {
              const minutes = e.currentTarget.valueAsNumber;

              if (!Number.isFinite(minutes) || minutes < 0) {
                e.currentTarget.value = String(
                  msToMinutes(entry.startOffset ?? 0),
                );

                setPreviewOffset(null);
                return;
              }

              const offset = Math.round(minutes * 60_000);

              // Lưu thời gian vào bài tập
              onChange({
                startOffset: offset,
                appearAfter: undefined,
              });

              setPreviewOffset(null);
            }}
            className="
    w-16 rounded border border-slate-200
    bg-white px-1.5 py-0.5 text-right
    text-xs outline-none focus:border-blue-400
  "
          />
        )}
      </div>
    </fieldset>
  );
}
