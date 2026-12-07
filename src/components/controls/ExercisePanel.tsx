import { createPortal } from "react-dom";
import {
  Play,
  Pause,
  Square,
  RotateCcw,
  Plus,
  Pencil,
  Save,
} from "lucide-react";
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
  "mat-tieu",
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

function formatAppearanceOffset(ms: number): string {
  const totalSeconds = Math.max(0, Math.round(ms / 1000));
  if (totalSeconds === 0) return "Xuất hiện khi bắt đầu";

  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `Xuất hiện sau ${minutes} phút ${seconds} giây`;
}

const formatPlaybackTime = (milliseconds: number) => {
  const totalSeconds = Math.floor(milliseconds / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes.toString().padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`;
};
function buildLostAnnouncement(
  aircraftId: string,
  coordinateGridId: string | undefined,
  elapsedMinutes: string,
): string[] {
  const readDigits = (value: string) => value.replace(/\D/g, "").split("");

  const gridDigits = readDigits(coordinateGridId ?? "");

  // Ví dụ: "61 125" -> ["6", "1"] và ["1", "2", "5"]
  const gridPart1 = gridDigits.slice(0, 2);
  const gridPart2 = gridDigits.slice(2);

  const groups: string[][] = [
    readDigits(aircraftId),
    gridPart1,
    gridPart2,
    ["mat-tieu"],
    readDigits(elapsedMinutes),
  ];

  return groups
    .filter((group) => group.length > 0)
    .flatMap((group, index) => (index === 0 ? group : ["silence", ...group]));
}
// Đọc 1 điểm mới, dùng chung cho máy phát và máy nhận
function announcePoint(
  aircraft: Pick<AirCraft, "id" | "name" | "aircraftCode" | "altitude">,
  point: Point,
  pointIndex: number,
  elapsedMs: number,
  isLastPoint = false,
) {
  const elapsedMinutes = formatElapsedMinutes(elapsedMs);

  const name = aircraft.name || aircraft.id;

  const audioFiles = isLastPoint
    ? buildLostAnnouncement(name, point.coordinateGridId, elapsedMinutes)
    : buildPointAnnouncement({
        name,
        coordinateGridId: point.coordinateGridId,
        aircraftCode: aircraft.aircraftCode,
        altitude: aircraft.altitude,
        pointIndex,
        elapsedMinutes,
      });

  if (audioFiles.length === 0) return;

  console.debug("[ANNOUNCE POINT]", {
    aircraftId: aircraft.id,
    pointIndex,
    elapsedMs,
    elapsedMinutes,
    isLastPoint,
    audioFiles,
  });

  void speechService
    .enqueue(audioFiles, {
      speed: 1.2,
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
  const [playbackControllerReady, setPlaybackControllerReady] = useState(false);
  const [remoteAircrafts, setRemoteAircrafts] = useState<AirCraft[]>([]);
  const remoteSession = useRef<string | null>(null);
  const remoteStartOffsets = useRef(new Map<string, number>());
  const remotePausedRef = useRef(false);
  const [remotePaused, setRemotePaused] = useState(false);
  const pendingResume = useRef(false);
  const setRemotePause = useCallback((paused: boolean) => {
    remotePausedRef.current = paused;
    setRemotePaused(paused);
  }, []);
  const received = useRef(new Map<string, number>());
  const session = useRef<string | null>(null);
  const sent = useRef(new Map<string, number>());
  // Điểm đã đọc ở máy phát (theo từng máy bay)
  const spoken = useRef(new Map<string, number>());
  const [following, setFollowing] = useState(false);
  const hostRef = useRef(false);
  // Tua chi xem local; dong bo lai khi nguoi dung bam Phat.
  const previewRatioRef = useRef<number | null>(null);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const pendingSnapshot = useRef<{
    elapsedMs: number;
    startSent: boolean;
  } | null>(null);
  const clearPreview = useCallback(() => {
    previewRatioRef.current = null;
    setIsPreviewing(false);
  }, []);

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
    pendingSnapshot.current = null;
    pendingResume.current = false;
    clearPreview();
    sent.current.clear();
    spoken.current.clear();
    speechService.stop();
  }, [clearPreview]);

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
  const isRecording = recordingId !== null;
  const recordingRef = useRef(isRecording);
  recordingRef.current = isRecording;

  // Nhận sự kiện từ WebSocket (máy theo dõi)
  useEffect(() => {
    if (!isExerciseMode) return;
    exerciseService.connect(
      (event: ExerciseEvent) => {
        // Máy đang phát hoặc đang ghi thì bỏ qua sự kiện từ máy khác
        if (hostRef.current || recordingRef.current) return;
        const key = `${event.senderId}:${event.sessionId}`;

        if (event.type === "STOP") {
          if (remoteSession.current !== key) return;
          remoteSession.current = null;
          setRemotePause(false);
          received.current.clear();
          remoteStartOffsets.current.clear();
          speechService.stop(); // Máy phát dừng thì máy nhận cũng tắt tiếng
          setRemoteAircrafts([]);
          setFollowing(false);
          return;
        }

        // PAUSE/RESUME chi ap dung cho phien dang theo doi.
        // Khong xoa duong bay va khong reset lich su point.
        if (event.type === "PAUSE" || event.type === "RESUME") {
          if (remoteSession.current !== key) return;
          const paused = event.type === "PAUSE";
          setRemotePause(paused);
          if (paused) speechService.stop();
          return;
        }

        if (event.type === "START" || remoteSession.current !== key) {
          remoteSession.current = key;
          setRemotePause(false);
          received.current.clear();
          remoteStartOffsets.current.clear();
          speechService.stop(); // Phiên mới thì bỏ tiếng của phiên cũ
          setRemoteAircrafts([]);
          setFollowing(true);
          setActiveId(null);
          setView("list");
          stopPlayback();
        }

        if (event.type !== "POINT" || remotePausedRef.current) return;

        const {
          aircraft,
          aircraftId,
          point,
          pointIndex,
          elapsedMs,
          startOffset,
        } = event;

        if (!aircraft || !aircraftId || !point || pointIndex == null) {
          return;
        }

        if (pointIndex <= (received.current.get(aircraftId) ?? -1)) {
          return;
        }

        // Ưu tiên startOffset được gửi trực tiếp từ máy phát
        if (
          typeof startOffset === "number" &&
          Number.isFinite(startOffset) &&
          startOffset >= 0
        ) {
          remoteStartOffsets.current.set(aircraftId, startOffset);
        }

        // Tương thích với event cũ chưa có startOffset
        else if (typeof elapsedMs === "number" && Number.isFinite(elapsedMs)) {
          remoteStartOffsets.current.set(
            aircraftId,
            Math.max(0, elapsedMs - pointIndex * PLAYBACK_SEGMENT_DURATION),
          );
        }

        console.debug("[REMOTE AIRCRAFT TIME]", {
          aircraftId,
          pointIndex,
          elapsedMs,
          startOffset,
          resolvedOffset: remoteStartOffsets.current.get(aircraftId),
        });

        received.current.set(aircraftId, pointIndex);

        // POINT thong thuong chi co metadata. POINT dong bo co prefix points.
        // Khong doc lai cac diem da qua khi may phat tiep tuc sau khi tua.
        const snapshotPoints = (aircraft as Partial<AirCraft>).points;
        const isSnapshot =
          Array.isArray(snapshotPoints) &&
          snapshotPoints.length > 0 &&
          snapshotPoints.length === pointIndex + 1;

        if (!isSnapshot) {
          const isLastPoint = aircraft.status === "LOST";

          announcePoint(
            { ...aircraft, id: aircraftId },
            point,
            pointIndex,
            elapsedMs ?? 0,
            isLastPoint,
          );
        }

        // Vẫn vẽ tất cả các point trên bản đồ
        setRemoteAircrafts((prev) => {
          const old = prev.find((a) => a.id === aircraftId);

          const next: AirCraft = {
            ...aircraft,
            id: aircraftId,
            points: isSnapshot
              ? snapshotPoints!.map((p) => ({ ...p }))
              : [...(old?.points ?? []), point],
          };

          return old
            ? prev.map((a) => (a.id === aircraftId ? next : a))
            : [...prev, next];
        });
      },
      (connected) => {
        setWsConnected(connected);
        if (!connected) speechService.stop();
      },
    );

    return () => {
      endSession(); // báo STOP (nếu đang phát) + tắt tiếng
      remoteSession.current = null;
      setRemotePause(false);
      received.current.clear();
      remoteStartOffsets.current.clear();
      setRemoteAircrafts([]);
      setFollowing(false);
      setWsConnected(false);
      void exerciseService.disconnect();
    };
  }, [isExerciseMode, stopPlayback, endSession, setRemotePause]);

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
    if (
      following ||
      hostRef.current ||
      isPreviewing ||
      playbackState.status !== "idle"
    )
      return;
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

      setRecordingId(activeExercise.id);
      setIsPlaybackPanelOpen(true);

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
    setRecordingId(exercise.id);
    setIsPlaybackPanelOpen(true);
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

  // Moi lan tiep tuc sau khi tua, tao phien moi de xoa du lieu cu o may nhan.
  // Gui mot POINT snapshot / aircraft da xuat hien, kem prefix duong bay.
  // Backend can chuyen tiep nguyen ven aircraft.points.
  const flushPendingSnapshot = useCallback((): boolean => {
    const snapshot = pendingSnapshot.current;
    if (!snapshot) return true;
    const sessionId = session.current;
    if (!activeId || !sessionId || !exerciseService.isConnected()) return false;

    if (!snapshot.startSent) {
      if (
        !exerciseService.publish({
          type: "START",
          sessionId,
          exerciseId: activeId,
        })
      ) {
        return false;
      }
      snapshot.startSent = true;
    }

    for (const entry of playbackEntries) {
      const { aircraft } = entry;
      const startOffset = entry.startOffset ?? 0;
      const elapsed = snapshot.elapsedMs - startOffset;
      if (elapsed < 0 || aircraft.points.length === 0) continue;
      const reached = Math.min(
        aircraft.points.length - 1,
        Math.floor(elapsed / PLAYBACK_SEGMENT_DURATION),
      );
      if ((sent.current.get(aircraft.id) ?? -1) >= reached) continue;

      const snapshotAircraft: AirCraft = {
        ...aircraft,

        status: reached === aircraft.points.length - 1 ? "LOST" : "ACTIVE",

        points: aircraft.points.slice(0, reached + 1),
      };
      if (
        !exerciseService.publish({
          type: "POINT",
          sessionId,
          exerciseId: activeId,
          aircraftId: aircraft.id,
          aircraft: snapshotAircraft,
          point: aircraft.points[reached],
          pointIndex: reached,
          startOffset,
          elapsedMs: getPointElapsedMs(reached, startOffset),
        })
      )
        return false;
      sent.current.set(aircraft.id, reached);
    }
    pendingSnapshot.current = null;
    return true;
  }, [activeId, playbackEntries]);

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

  const displayedAircraft = useMemo<AirCraft | null>(() => {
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

      status: selectedProgress.status === "completed" ? "LOST" : "ACTIVE",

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
    setPlaybackControllerReady(false);
    clearPreview();
    pendingSnapshot.current = null;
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
        if (
          previewRatioRef.current !== null ||
          !hostRef.current ||
          !session.current ||
          !activeId
        ) {
          return;
        }

        if (state.status !== "playing" && state.status !== "completed") {
          return;
        }

        let canPublish =
          exerciseService.isConnected() && flushPendingSnapshot();

        // RESUME phai den truoc cac POINT tiep theo. Thu lai neu gui loi.
        if (canPublish && pendingResume.current) {
          canPublish = exerciseService.publish({
            type: "RESUME",
            sessionId: session.current,
            exerciseId: activeId,
            elapsedMs: state.elapsedTime,
          });
          if (canPublish) pendingResume.current = false;
        }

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

          const lastSpoken = spoken.current.get(aircraft.id) ?? -1;

          for (let i = lastSpoken + 1; i <= reached; i++) {
            // Kiểm tra đây có phải điểm cuối không
            const isLastPoint = i === points.length - 1;

            announcePoint(
              aircraft,
              points[i],
              i,
              getPointElapsedMs(i, startOffset),
              isLastPoint,
            );

            spoken.current.set(aircraft.id, i);
          }

          // GỬI POINT QUA WEBSOCKET
          if (!canPublish) continue;

          const lastSent = sent.current.get(aircraft.id) ?? -1;

          for (let i = lastSent + 1; i <= reached; i++) {
            const isLastPoint = i === points.length - 1;

            const published = exerciseService.publish({
              type: "POINT",
              sessionId: session.current,
              exerciseId: activeId,

              aircraftId: aircraft.id,

              aircraft: {
                ...aircraft,

                // Tự động mất dấu khi tới điểm cuối
                status: isLastPoint ? "LOST" : "ACTIVE",
              },

              point: points[i],
              pointIndex: i,

              startOffset,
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
    setPlaybackControllerReady(true);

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
    clearPreview,
    flushPendingSnapshot,
  ]);
  useEffect(() => {
    const map = mapRef.current;

    if (!map || !mapReady || !isExerciseMode || !following) {
      return;
    }

    const entries: ExerciseEntry[] = remoteAircrafts.map((aircraft) => {
      const coordinates = aircraft.points.map((p): [number, number] => [
        p.lng,
        p.lat,
      ]);

      return {
        aircraft,

        // Giữ nguyên thời gian xuất hiện trong bài tập
        startOffset: remoteStartOffsets.current.get(aircraft.id) ?? 0,

        // Bo cong đường bay giống máy phát
        path:
          coordinates.length >= 2
            ? smoothLine(coordinates, 1.0, 24)
            : coordinates,
      };
    });

    const frames = entries.flatMap(({ aircraft, path }) => {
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

      const isLost = aircraft.status === "LOST";

      return [
        {
          id: aircraft.id,

          color: aircraft.color ?? "red",

          status: isLost ? "completed" : "flying",

          visible: true,

          position: point,

          bearing,

          currentPointIndex: aircraft.points.length - 1,

          trail: path,

          progress: isLost ? 1 : 0,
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

  const flyingCount = playbackState.aircrafts.filter(
    (aircraft) => aircraft.status === "flying",
  ).length;

  const waitingCount =
    playbackState.status === "idle" && playbackState.aircrafts.length === 0
      ? playbackEntries.length
      : playbackState.aircrafts.filter(
          (aircraft) => aircraft.status === "waiting",
        ).length;

  const completedCount = playbackState.aircrafts.filter(
    (aircraft) => aircraft.status === "completed",
  ).length;

  // Du lieu bai tap, khong phai danh sach frame luc dang phat.
  const hasPlaybackRoute = playbackEntries.length > 0;
  const canPlay =
    isExerciseMode &&
    !!activeExercise &&
    mapReady &&
    playbackControllerReady &&
    hasPlaybackRoute &&
    !isRecording &&
    !following;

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
    canPlay &&
    playbackState.status !== "playing" &&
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
    const controller = playbackRef.current;
    if (
      !canSeek ||
      !controller ||
      controller.getState().status === "playing" ||
      !startPlayback()
    )
      return;

    // Gan co truoc seekTo vi controller co the goi onStateChange dong bo.
    // Khong publish START/STOP/POINT trong luc tua.
    const target = Math.max(0, Math.min(1, ratio));
    previewRatioRef.current = target;
    setIsPreviewing(true);
    speechService.stop();
    controller.seekTo(target);
    // Bao ve neu implementation seekTo tu chuyen sang playing.
    if (controller.getState().status === "playing") controller.pause();
    setPlaybackState(controller.getState());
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
  const beginSession = (snapshotElapsedMs?: number) => {
    if (!activeId) return false;
    session.current = createExerciseId();
    sent.current.clear();
    spoken.current.clear();
    speechService.stop();
    hostRef.current = true;
    pendingSnapshot.current = null;
    pendingResume.current = false;
    clearPreview();

    if (snapshotElapsedMs !== undefined && snapshotElapsedMs > 0) {
      // Nhung point <= moc tua da la lich su, khong phat am thanh lai.
      for (const { aircraft, startOffset } of playbackEntries) {
        const elapsed = snapshotElapsedMs - (startOffset ?? 0);
        if (elapsed < 0 || !aircraft.points.length) continue;
        spoken.current.set(
          aircraft.id,
          Math.min(
            aircraft.points.length - 1,
            Math.floor(elapsed / PLAYBACK_SEGMENT_DURATION),
          ),
        );
      }
      pendingSnapshot.current = {
        elapsedMs: snapshotElapsedMs,
        startSent: false,
      };
      flushPendingSnapshot();
    } else {
      exerciseService.publish({
        type: "START",
        sessionId: session.current,
        exerciseId: activeId,
      });
    }
    return true;
  };
  const handlePlay = () => {
    const controller = playbackRef.current;
    if (!canPlay || !controller || controller.getState().status === "playing")
      return;
    if (!startPlayback()) return;

    const previewRatio = previewRatioRef.current;
    if (previewRatio !== null) {
      // Tua den cuoi: nut phat se phat lai tu dau.
      if (previewRatio >= 1) {
        if (beginSession()) controller.replay();
        return;
      }
      const expectedMs = controller.getState().totalTime * previewRatio;
      // Neu seekTo dua ve paused, resume se giu timeline. Neu controller
      // van idle, khoi dong va dat lai moc tua trong khi co preview con bat.
      if (controller.getState().status === "paused") {
        controller.resume();
      } else {
        controller.play();
        controller.seekTo(previewRatio);
        if (controller.getState().status === "paused") controller.resume();
      }
      const actual = controller.getState();
      if (
        actual.status !== "playing" ||
        Math.abs(actual.elapsedTime - expectedMs) > 100
      ) {
        // Khong phat nham tu dau neu controller khong ho tro resume sau seek.
        if (actual.status === "playing") controller.pause();
        controller.seekTo(previewRatio);
        if (controller.getState().status === "playing") controller.pause();
        setPlaybackState(controller.getState());
        window.alert(
          "Bộ phát chưa hỗ trợ tiếp tục từ vị trí tua. Vui lòng kiểm tra seekTo/resume trong exercise.playback.ts.",
        );
        return;
      }
      beginSession(expectedMs);
      return;
    }

    if (controller.getState().status === "paused" && hostRef.current) {
      const sessionId = session.current;
      // Khong doc lai cau bi cat khi Pause; giu nguyen spoken/sent.
      if (sessionId && activeId) {
        pendingResume.current = !exerciseService.publish({
          type: "RESUME",
          sessionId,
          exerciseId: activeId,
          elapsedMs: controller.getState().elapsedTime,
        });
      }
      controller.resume();
    } else if (beginSession()) controller.play();
  };
  const handlePause = () => {
    const controller = playbackRef.current;
    if (following || !controller || controller.getState().status !== "playing")
      return;
    controller.pause();
    speechService.stop();
    pendingResume.current = false;
    if (hostRef.current && session.current && activeId) {
      const published = exerciseService.publish({
        type: "PAUSE",
        sessionId: session.current,
        exerciseId: activeId,
        elapsedMs: controller.getState().elapsedTime,
      });
      if (!published)
        console.warn(
          "[EXERCISE PAUSE] Chua gui duoc lenh tam dung den may nhan.",
        );
    }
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
    const controller = playbackRef.current;
    if (!canPlay || !controller || !startPlayback()) return;
    if (beginSession()) controller.replay();
  };
  const handleChangeSpeed = (speed: number) => {
    if (!following && !isRecording) playbackRef.current?.setSpeed(speed);
  };

  // Thanh phát độc lập: không phụ thuộc trạng thái đóng/mở panel soạn.
  const showPlaybackControls =
    isExerciseMode && !!activeExercise && !isRecording && !following;
  const showFollowingControls = isExerciseMode && following;
  const isPlaying = playbackState.status === "playing";

  const controlButtonClass =
    "inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-md " +
    "border border-slate-200 px-2 text-xs font-medium text-slate-700 " +
    "hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 " +
    "focus-visible:outline-blue-500 disabled:cursor-not-allowed disabled:opacity-40";

  const playbackControls = showPlaybackControls && (
    <section
      aria-label="Điều khiển phát bài tập"
      className="pointer-events-auto absolute bottom-6 left-1/2 z-[1000] w-[460px] max-w-[calc(100%_-_24px)] -translate-x-1/2 rounded-lg border border-slate-300 bg-white px-3 py-2 shadow-md"
    >
      <div className="flex items-center justify-between gap-2 text-xs">
        <div className="flex min-w-0 items-center gap-1.5">
          <span
            className={`h-1.5 w-1.5 shrink-0 rounded-full ${wsConnected ? "bg-emerald-500" : "bg-slate-400"}`}
            title={
              wsConnected ? "WebSocket đã kết nối" : "Chưa kết nối - phát local"
            }
          />
          <span className="truncate font-semibold text-slate-800">
            {activeExercise?.name}
          </span>
        </div>
        <span className="shrink-0 text-slate-500">
          {isPreviewing
            ? "Xem trước · Chỉ máy này"
            : STATUS_LABEL[playbackState.status]}
        </span>
      </div>

      <div className="mt-1 flex items-center gap-2 text-[11px] tabular-nums text-slate-600">
        <span className="shrink-0">
          {formatPlaybackTime(
            scrubProgress === null
              ? playbackState.elapsedTime
              : displayProgress * playbackState.totalTime,
          )}
        </span>
        <div className="min-w-0 flex-1">
          <div
            ref={progressBarRef}
            role="slider"
            tabIndex={canSeek ? 0 : -1}
            aria-label="Tua xem trước bài tập"
            title={
              canSeek
                ? "Tua xem trước: không gửi WebSocket, không phát âm thanh"
                : "Tạm dừng để tua"
            }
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
              canSeek ? "cursor-pointer" : "cursor-not-allowed opacity-60"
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
        </div>
        <span className="shrink-0">
          {formatPlaybackTime(playbackState.totalTime)}
        </span>
      </div>

      <div className="mt-1 flex flex-wrap items-center justify-center gap-1.5">
        <button
          type="button"
          aria-label="Phát lại từ đầu"
          title="Phát lại từ đầu"
          disabled={!canPlay}
          onClick={handleReplay}
          className={controlButtonClass}
        >
          <RotateCcw size={15} />
        </button>
        <button
          type="button"
          aria-label={isPlaying ? "Tạm dừng" : "Phát bài tập"}
          disabled={!canPlay}
          onClick={isPlaying ? handlePause : handlePlay}
          className="inline-flex h-8 min-w-[110px] items-center justify-center gap-1.5 rounded-md bg-slate-800 px-3 text-xs font-semibold text-white hover:bg-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {isPlaying ? <Pause size={15} /> : <Play size={15} />}
          {isPlaying
            ? "Tạm dừng"
            : isPreviewing
              ? previewRatioRef.current === 1
                ? "Phát lại"
                : "Phát từ đây"
              : playbackState.status === "paused"
                ? "Tiếp tục"
                : "Phát bài tập"}
        </button>
        <button
          type="button"
          aria-label="Dừng bài tập"
          title="Dừng bài tập"
          disabled={playbackState.status === "idle" && !isPreviewing}
          onClick={handleStop}
          className={controlButtonClass}
        >
          <Square size={14} />
        </button>
        <select
          aria-label="Tốc độ phát"
          title="Tốc độ phát"
          value={playbackState.speedMultiplier}
          disabled={!canPlay}
          onChange={(event) => handleChangeSpeed(Number(event.target.value))}
          className="h-8 rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-700 outline-none focus:border-blue-400 disabled:opacity-40"
        >
          <option value={1}>1x</option>
          <option value={2}>2x</option>
          <option value={5}>5x</option>
          <option value={10}>10x</option>
        </select>
      </div>
      {isPreviewing && (
        <p className="mt-1 text-center text-[10px] text-slate-500">
          Đang xem trước. Bấm Phát từ đây để đồng bộ lại các máy nhận.
        </p>
      )}
      {isPlaying && (
        <p className="mt-1 text-center text-[10px] text-slate-400">
          Tạm dừng để tua.
        </p>
      )}
      <div className="mt-1 flex flex-wrap items-center justify-center gap-x-3 text-[10px] tabular-nums text-slate-500">
        <span>
          Đang bay: <b className="text-slate-700">{flyingCount}</b>
        </span>
        <span>
          Chờ: <b className="text-slate-700">{waitingCount}</b>
        </span>
        <span>
          Hoàn thành: <b className="text-slate-700">{completedCount}</b>
        </span>
      </div>
    </section>
  );

  // Máy nhận chỉ xem trạng thái, không có quyền điều khiển máy phát.
  const followingControls = showFollowingControls && (
    <div
      role="status"
      className="pointer-events-auto absolute bottom-6 left-1/2 z-[1000] max-w-[calc(100%_-_24px)] -translate-x-1/2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs shadow-md"
    >
      <div className="flex items-center gap-2 whitespace-nowrap">
        <span
          className={`h-1.5 w-1.5 rounded-full ${remotePaused ? "bg-amber-500" : "bg-emerald-500"}`}
        />
        <span className="font-medium text-slate-700">
          {remotePaused ? "Bài tập đang tạm dừng" : "Đang theo dõi bài tập"}
        </span>
        <span className="text-slate-500">{remoteAircrafts.length} tốp</span>
      </div>
    </div>
  );

  // Thanh cong cu soan bai tap, doc lap voi panel danh sach.
  const canCompose =
    !following &&
    !hostRef.current &&
    !isPreviewing &&
    playbackState.status === "idle";

  const content = (
    <div className="relative inline-flex shrink-0 items-center gap-1.5">
      <button
        type="button"
        onClick={() => setIsPlaybackPanelOpen((prev) => !prev)}
        aria-expanded={isPlaybackPanelOpen}
        className="pointer-events-auto flex h-8 shrink-0 items-center gap-2 rounded-md border border-gray-300 bg-white px-3 hover:bg-gray-50"
      >
        <span className="text-xs font-semibold text-slate-700">Bài tập</span>
        <span className="text-xs text-slate-500">
          {isPlaybackPanelOpen ? "▲" : "▼"}
        </span>
      </button>

      {!following && (
        <button
          type="button"
          disabled={!isRecording && !canCompose}
          onClick={isRecording ? stopRecording : startRecording}
          className={`pointer-events-auto inline-flex h-8 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-md border px-3 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
            isRecording
              ? "border-slate-700 bg-slate-700 text-white hover:bg-slate-800"
              : "border-gray-300 bg-white text-slate-700 hover:bg-slate-50"
          }`}
        >
          {isRecording ? (
            <Save size={14} aria-hidden="true" />
          ) : activeExercise ? (
            <Pencil size={14} aria-hidden="true" />
          ) : (
            <Plus size={14} aria-hidden="true" />
          )}
          {isRecording
            ? "Lưu bài tập"
            : activeExercise
              ? "Chỉnh sửa bài tập"
              : "Bắt đầu soạn"}
        </button>
      )}

      {isRecording && (
        <span
          className="flex shrink-0 items-center gap-1 whitespace-nowrap px-1 text-[11px] text-slate-600"
          role="status"
        >
          <span
            className="h-1.5 w-1.5 rounded-full bg-amber-500"
            aria-hidden="true"
          />
          Đang soạn
        </span>
      )}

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
              </div>

              {exercises.length === 0 ? (
                <p className="rounded bg-slate-50 p-2 text-xs text-slate-500">
                  Chưa có bài tập nào. Bấm “Bắt đầu soạn” trên thanh công cụ để
                  tạo bài tập mới.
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
                  {isRecording
                    ? "Đang soạn"
                    : STATUS_LABEL[playbackState.status]}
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

              {isRecording && (
                <p className="rounded bg-slate-50 px-2 py-1.5 text-[11px] leading-relaxed text-slate-600">
                  Thêm máy bay, chỉnh sửa đường bay và thời điểm xuất hiện. Bấm
                  “Lưu bài tập” trên thanh công cụ khi hoàn tất.
                </p>
              )}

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
                    <div className="custom-scrollbar flex max-h-[40dvh] flex-col gap-1 overflow-y-auto">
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
            </>
          )}
        </div>
      )}
    </div>
  );
  return (
    <>
      {isExerciseMode && toolbarSlot && createPortal(content, toolbarSlot)}
      {playbackControls}
      {followingControls}
      {isExerciseMode &&
        (isPlayback || following) &&
        displayedAircraft &&
        (following ||
          (selectedProgress && selectedProgress.status !== "waiting")) && (
          <div className="pointer-events-auto absolute bottom-36 right-12 z-[1100] max-w-[85vw]">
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
            setPreviewOffset(null);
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
            aria-label={`Thời điểm xuất hiện của tốp ${label} (phút)`}
            defaultValue={msToMinutes(entry.startOffset ?? 0)}
            onChange={(e) => {
              const minutes = e.currentTarget.valueAsNumber;
              setPreviewOffset(
                Number.isFinite(minutes) && minutes >= 0
                  ? Math.round(minutes * 60_000)
                  : null,
              );
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                e.currentTarget.blur();
              }
            }}
            onBlur={(e) => {
              const minutes = e.currentTarget.valueAsNumber;
              const offset = Math.round(minutes * 60_000);
              if (!Number.isSafeInteger(offset) || offset < 0) {
                e.currentTarget.value = String(
                  msToMinutes(entry.startOffset ?? 0),
                );
                setPreviewOffset(null);
                return;
              }
              onChange({ startOffset: offset, appearAfter: undefined });
              setPreviewOffset(null);
            }}
            className="w-16 rounded border border-slate-200 px-1.5 py-0.5 text-right text-xs outline-none focus:border-blue-400"
          />
        )}
      </div>
    </fieldset>
  );
}
