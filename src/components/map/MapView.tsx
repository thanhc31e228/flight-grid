import { useCallback, useEffect, useRef, useState } from "react";

import {
  Map as MapLibreMap,
  NavigationControl,
  setWorkerUrl,
  type MapMouseEvent,
  type MapLayerMouseEvent,
  type ErrorEvent,
  GeolocateControl,
} from "maplibre-gl";

import "maplibre-gl/dist/maplibre-gl.css";

import { MAP_CONFIG } from "../../config/map.config";

import { registerMapEvents } from "./MapEvents";

import { registerWaypointHoverEvents } from "./MapHoverEvents";

import type { GridCell, AirCraft } from "../MapTiler/types/map.types";

import { useMapContext } from "../../context/MapContext";
import { usePlaceContext } from "../../context/PlaceContext";
import { addPlaces, addPlacesLayers, togglePlaceLayers } from "./layers";
import { setMeasurementTool } from "../MapTiler/utils/measurement.tool";
import {
  getMapStyleUrl,
  loadMapStyleId,
  MapStyleId,
} from "../../features/map/baseMaps";
import { toggleAzimuthLayers } from "./layers/azimuth.layers";
import { togglePlaceLabel } from "./layers/place-label.toggle";
import { setZoneLayer } from "./layers/zone.layer";
import { updateWaypoints } from "./layers/waypoint.update";
import { updateGridLabels } from "./layers/grid.layers";
import { initializeMapLayers } from "./layers/initialize";
import { getBaseCoordinates } from "../../utils/map.storage";
import { isAircraftNearPoint } from "./layers/waypoint.alert";
import {
  stopWaypointPlaneBlink,
  syncWaypointPlaneBlink,
} from "./layers/waypoint.animation";
import { getZoneRadius } from "./layers/layer.utils";
import type { PlaybackController } from "../MapTiler/playback/playback.types";
import { addPlaybackLayer } from "../MapTiler/playback/playback.layers";

import ExercisePanel from "../controls/ExercisePanel";
import { useUser } from "../../context/UserContext";
import { isCoordinates57 } from "../../utils/funcUtils";
import { configureMapLabels } from "../settings/mapLabels";
import { MapFocusTarget } from "../../features/map/map-focus.types";
import { useActiveAircrafts } from "../../hooks/useActiveAircrafts";
import { useAppMode } from "../AppModeContext";
import { useExerciseContext } from "../../context/ExerciseContext";
import Loading from "../common/Loading";

// ======================================
// TYPES
// ======================================

type MapViewProps = {
  aircrafts: AirCraft[];

  focusTarget?: MapFocusTarget | null;

  onOpenGridContextMenu: (data: {
    cell: GridCell;
    x: number;
    y: number;
  }) => void;

  gridLabels: string[];
};

// ======================================
// CONFIG
// ======================================

const API_KEY = process.env.REACT_APP_MAPTILER_API_KEY;

setWorkerUrl(
  new URL(
    "maplibre-gl/dist/maplibre-gl-worker.mjs",
    import.meta.url,
  ).toString(),
);

// ======================================
// MAP VIEW
// ======================================

export default function MapView({
  onOpenGridContextMenu,
  gridLabels,
  focusTarget,
}: MapViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);

  // Mức zoom trước khi kích hoạt chế độ focus
  const previousZoomRef = useRef<number | null>(null);
  // Map đã load xong và đã khởi tạo layer chưa.
  // Dùng state (không dùng ref) để các effect phía dưới chạy lại khi map sẵn sàng.
  const [mapReady, setMapReady] = useState(false);

  // Playback bài tập cho aircraft đang được chọn
  const playbackRef = useRef<PlaybackController | null>(null);
  // ======================================
  // CONTEXT
  // ======================================
  const { isExerciseMode } = useAppMode();

  const { getRecordingEntries } = useExerciseContext();
  const {
    selectedAircraftId,
    aircrafts: contextAircrafts,
    aircraftsRef,
    addPoint,
    getLastPoint,
    setAircraftSelected,
    setSelectedAircraftId,
    aircraftSelected,
  } = useActiveAircrafts();

  const {
    commitGridSelected,
    showAzimuth,
    showPlace: showPlaceLabel,
    baseCoordinates,
    mapStyleId,
    setRange,
  } = useMapContext();
  const { user } = useUser();

  const userRef = useRef(user);

  useEffect(() => {
    userRef.current = user;
  }, [user]);
  // Style đang áp dụng trên map (lúc tạo map dùng style nào thì khởi tạo bằng style đó)
  const appliedStyleRef = useRef<MapStyleId>(mapStyleId);

  // Khi tạo map, dùng style đã lưu thay vì style cố định:
  // new maplibregl.Map({ container, style: getMapStyleUrl(mapStyleId), ... })

  // Đổi style khi người dùng chọn trong menu
  useEffect(() => {
    const map = mapRef.current; // tên ref giữ map instance trong MapView
    if (!map) return;
    if (appliedStyleRef.current === mapStyleId) return;

    appliedStyleRef.current = mapStyleId;
    map.setStyle(getMapStyleUrl(mapStyleId));
  }, [mapStyleId]);
  useEffect(() => {
    const map = mapRef.current;

    if (!map || !mapReady) return;

    const handlePointClick = (e: MapLayerMouseEvent) => {
      const aircraftId = e.features?.[0]?.properties?.aircraftId;
      console.log("sdfsdfd");
      if (aircraftId != null) {
        setSelectedAircraftId(String(aircraftId));
      }
    };

    map.on("click", "points-layer", handlePointClick);

    return () => {
      map.off("click", "points-layer", handlePointClick);
    };
  }, [mapReady, setSelectedAircraftId]);

  const { places, showPlace, setPlaceSelected } = usePlaceContext();

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    toggleAzimuthLayers(map, showAzimuth);
  }, [showAzimuth]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    togglePlaceLabel(map, showPlaceLabel);
  }, [showPlaceLabel]);

  // Scale label theo mức zoom của map
  useEffect(() => {
    const map = mapRef.current;

    // Map chưa load thì chưa gắn sự kiện
    if (!map || !mapReady) return;

    const BASE_ZOOM = 12; // mức zoom mà label có kích thước gốc (scale = 1)
    const MIN_SCALE = 0.6;
    const MAX_SCALE = 1.6;

    const updateLabelScale = () => {
      // Mỗi cấp zoom thay đổi ~15% kích thước, giới hạn trong [MIN, MAX]
      const raw = 1 + (map.getZoom() - BASE_ZOOM) * 0.15;
      const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, raw));
      map.getContainer().style.setProperty("--label-scale", scale.toFixed(3));
    };

    updateLabelScale(); // áp dụng ngay lần đầu
    map.on("zoom", updateLabelScale);
    addPlacesLayers(map, (place) => {
      setPlaceSelected(place);
    });
    return () => {
      map.off("zoom", updateLabelScale);
    };
  }, [mapReady, setPlaceSelected]);
  const updateRangeBaseCoordinates = useCallback(
    (map: MapLibreMap, altitudeM?: number) => {
      if (isCoordinates57(baseCoordinates)) {
        setRange(6000);
        if (altitudeM) {
          setZoneLayer(map, baseCoordinates, MAP_CONFIG.RANGE_M_57, altitudeM);
        } else {
          setZoneLayer(map, baseCoordinates, MAP_CONFIG.RANGE_M_57, 100);
        }
      } else {
        if (altitudeM) {
          setZoneLayer(map, baseCoordinates, MAP_CONFIG.RANGE_M_37, altitudeM);
        } else {
          setZoneLayer(map, baseCoordinates, MAP_CONFIG.RANGE_M_37, 100);
        }
        setRange(3500);
      }
    },
    [baseCoordinates, setRange],
  );
  // Cập nhật Zone và Measurement theo tọa độ mới
  useEffect(() => {
    const map = mapRef.current;

    // Map chưa load thì chưa khởi tạo Measurement
    if (!map || !mapReady) return;
    updateRangeBaseCoordinates(map);
    // Khởi tạo Measurement theo tâm mới
    const cleanupMeasurement = setMeasurementTool(map, baseCoordinates);

    return () => {
      cleanupMeasurement();
    };
  }, [mapReady, baseCoordinates, updateRangeBaseCoordinates]);

  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;

    // altitude lưu theo hm (có thể là string) -> ép sang number rồi đổi sang m
    const altitudeHm = Number(aircraftSelected?.altitude);
    const altitudeM = Number.isFinite(altitudeHm) ? altitudeHm * 100 : 0;

    updateRangeBaseCoordinates(map, altitudeM);
  }, [
    mapReady,
    aircraftSelected?.altitude,
    aircraftSelected?.id,
    baseCoordinates,
    updateRangeBaseCoordinates,
  ]);

  const aircraftList = contextAircrafts;
  // ======================================
  // RECORDER + LỊCH XUẤT HIỆN
  // ======================================

  function parseAltitudeM(raw: unknown): number | null {
    const n = parseFloat(String(raw ?? "").replace(",", "."));
    if (!Number.isFinite(n)) return null;
    return n * MAP_CONFIG.ALTITUDE_UNIT_M;
  }
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;

    const baseCoords = getBaseCoordinates();

    const nearIds = aircraftList
      .filter((aircraft) => {
        // Không đưa máy bay mất dấu vào animation
        if (aircraft.status === "LOST") {
          return false;
        }

        const lastPoint = aircraft.points.at(-1);

        if (!lastPoint) return false;

        const altitudeM = parseAltitudeM(aircraft.altitude);
        if (altitudeM === null) return false;
        if (isCoordinates57(baseCoordinates)) {
          const radiusM = getZoneRadius(MAP_CONFIG.RANGE_M_57, altitudeM);
          return isAircraftNearPoint(
            [lastPoint.lng, lastPoint.lat],
            baseCoords,
            radiusM,
          );
        } else {
          const radiusM = getZoneRadius(MAP_CONFIG.RANGE_M_37, altitudeM);
          return isAircraftNearPoint(
            [lastPoint.lng, lastPoint.lat],
            baseCoords,
            radiusM,
          );
        }
      })
      .map((aircraft) => aircraft.id);

    syncWaypointPlaneBlink(map, nearIds);
  }, [mapReady, aircraftList, baseCoordinates]);
  // Chỉ dừng animation khi component unmount
  useEffect(() => {
    return () => {
      if (mapRef.current) stopWaypointPlaneBlink(mapRef.current);
    };
  }, []);
  // ======================================
  // LATEST VALUES REFS
  // ======================================

  const selectedAircraftIdRef = useRef<string | null>(selectedAircraftId);

  const activeAircraftsRef = useRef(aircraftsRef);
  const setAircraftSelectedRef = useRef(setAircraftSelected);
  useEffect(() => {
    activeAircraftsRef.current = aircraftsRef;
    setAircraftSelectedRef.current = setAircraftSelected;
  }, [aircraftsRef, setAircraftSelected]);

  const addPointRef = useRef(addPoint);
  const getLastPointRef = useRef(getLastPoint);
  const commitGridSelectedRef = useRef(commitGridSelected);
  useEffect(() => {
    getLastPointRef.current = getLastPoint;
    commitGridSelectedRef.current = commitGridSelected;
  }, [getLastPoint, commitGridSelected]);

  const gridLabelsRef = useRef<string[]>(gridLabels);

  const onOpenGridContextMenuRef = useRef(onOpenGridContextMenu);

  // ======================================
  // SYNC REFS
  // ======================================

  useEffect(() => {
    selectedAircraftIdRef.current = selectedAircraftId;
  }, [selectedAircraftId]);

  useEffect(() => {
    addPointRef.current = addPoint;
  }, [addPoint]);

  useEffect(() => {
    gridLabelsRef.current = gridLabels;
  }, [gridLabels]);

  useEffect(() => {
    onOpenGridContextMenuRef.current = onOpenGridContextMenu;
  }, [onOpenGridContextMenu]);

  // ======================================
  // UPDATE PLACE LABELS
  // Chạy khi map sẵn sàng và mỗi khi danh sách địa điểm đổi (thêm/sửa/xóa)
  // ======================================

  // Cập nhật dữ liệu địa điểm khi danh sách thay đổi
  useEffect(() => {
    const map = mapRef.current;

    if (!map || !mapReady) return;

    addPlaces(map, places);
  }, [mapReady, places]);

  // Ẩn/hiện layer địa điểm
  useEffect(() => {
    const map = mapRef.current;

    if (!map || !mapReady) return;

    togglePlaceLayers(map, showPlace);
  }, [mapReady, showPlace, places]);

  // Bay tới địa điểm được chọn
  useEffect(() => {
    const map = mapRef.current;

    if (!map || !mapReady || !focusTarget) return;

    // Dừng animation trước đó nếu đang chạy
    map.stop();

    // Khôi phục mức zoom ban đầu
    if (focusTarget.type === "restore") {
      const previousZoom = previousZoomRef.current;

      if (previousZoom === null) return;

      previousZoomRef.current = null;

      map.easeTo({
        zoom: previousZoom,
        duration: 600,
        essential: true,
      });

      return;
    }

    // Lưu zoom trước khi focus lần đầu
    if (focusTarget.toggle) {
      if (previousZoomRef.current === null) {
        previousZoomRef.current = map.getZoom();
      }
    } else {
      // Focus địa điểm thông thường
      previousZoomRef.current = null;
    }

    // Focus đến tọa độ được yêu cầu
    map.flyTo({
      center: [focusTarget.lng, focusTarget.lat],
      zoom: Math.max(map.getZoom(), 14),
      duration: 800,
      essential: true,
    });
  }, [mapReady, focusTarget]);

  // ======================================
  // UPDATE GRID LABELS
  // ======================================
  useEffect(() => {
    const map = mapRef.current;

    if (!map || !mapReady) return;

    const startOffsets = isExerciseMode
      ? new Map<string, number>(
          getRecordingEntries().map((entry) => [
            entry.aircraft.id,
            entry.startOffset,
          ]),
        )
      : undefined;

    updateWaypoints(map, aircraftList, setAircraftSelected, {
      mode: isExerciseMode ? "exercise" : "live",
      startOffsets,
    });
  }, [
    aircraftList,
    setAircraftSelected,
    mapReady,
    getRecordingEntries,
    isExerciseMode,
  ]);
  useEffect(() => {
    const map = mapRef.current;

    if (!map || !map.isStyleLoaded()) return;

    updateGridLabels(map, gridLabelsRef.current);
  }, [gridLabels]);

  // ======================================
  // UPDATE AIRCRAFT ROUTES
  // ======================================

  // ======================================
  // HANDLE GRID CONTEXT MENU
  // ======================================

  const handleGridContextMenu = (e: MapMouseEvent) => {
    e.preventDefault();

    const map = mapRef.current;

    if (!map || !map.isStyleLoaded()) return;

    const features = map.queryRenderedFeatures(e.point, {
      layers: ["grid-fill"],
    });

    const gridFeature = features.find(
      (feature) => feature.layer.id === "grid-fill",
    );

    if (!gridFeature) return;

    const properties = gridFeature.properties;

    if (properties?.row === undefined || properties?.col === undefined) {
      return;
    }

    // onOpenGridContextMenuRef.current({
    //   cell,
    //   x: e.originalEvent.clientX,
    //   y: e.originalEvent.clientY,
    // });
  };
  useEffect(() => {
    const map = mapRef.current;

    if (!map || !mapReady) return;

    map.setCenter(baseCoordinates);
  }, [mapReady, baseCoordinates]);
  useEffect(() => {
    const container = containerRef.current;
    if (!container || !API_KEY) {
      console.error("Không tìm thấy MapTiler API Key");
      return;
    }

    let disposed = false;
    let initialized = false;

    let cleanupLayers: (() => void) | undefined;
    let cleanupEvents: (() => void) | undefined;
    let cleanupAnimation: (() => void) | undefined;
    let cleanupHover: (() => void) | undefined;

    // Lấy style từ localStorage, chưa có thì hàm tự ghi giá trị mặc định
    const initialStyleId = loadMapStyleId();
    appliedStyleRef.current = initialStyleId;
    const map = new MapLibreMap({
      container,
      style: getMapStyleUrl(initialStyleId),
      center: MAP_CONFIG.CENTER_GRID,
      zoom: MAP_CONFIG.INITIAL_ZOOM,
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
    });
    mapRef.current = map;
    map.addControl(new NavigationControl(), "bottom-right");
    const geolocateControl = new GeolocateControl({
      positionOptions: {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0,
      },

      trackUserLocation: true,
      showUserLocation: true,
      showAccuracyCircle: true,

      fitBoundsOptions: {
        maxZoom: 15,
      },
    });

    map.addControl(geolocateControl, "bottom-right");

    // ======================================
    // MAP LOAD
    // ======================================

    const handleLoad = () => {
      if (disposed || initialized) return;

      initialized = true;
      // cấu hình tên địa danh là tiếng việt
      map
        .getStyle()
        .layers.filter((l) => l.type === "symbol" && l.layout?.["text-field"])
        .forEach((l) => {
          map.setLayoutProperty(l.id, "text-field", [
            "coalesce",
            ["get", "name:vi"],
            ["get", "name"],
          ]);
        });
      // Điều chỉnh độ chi tiết tên địa danh theo zoom

      // Khởi tạo toàn bộ source và layer.
      // Giữ lại hàm dọn dẹp (xóa marker label, hover, cache...) để gọi khi unmount.
      cleanupLayers = initializeMapLayers(map);

      // Layer riêng để hiển thị máy bay đang playback, không ghi đè waypoint gốc.
      addPlaybackLayer(map);

      // Đồng bộ dữ liệu mới nhất.
      updateGridLabels(map, gridLabelsRef.current);
      const startOffsets = new Map<string, number>(
        getRecordingEntries().map((entry) => [
          entry.aircraft.id,
          entry.startOffset,
        ]),
      );

      updateWaypoints(
        map,
        activeAircraftsRef.current.current,
        (aircraft) => setAircraftSelectedRef.current(aircraft),
        {
          mode: isExerciseMode ? "exercise" : "live",
          startOffsets,
        },
      );

      // Đăng ký hover.
      cleanupHover = registerWaypointHoverEvents(map);

      // Đăng ký click và waypoint.
      cleanupEvents = registerMapEvents(
        map,
        async (aircraftId, point) => {
          return await addPointRef.current(aircraftId, point);
        },
        () => selectedAircraftIdRef.current,
        (id) => getLastPointRef.current(id),
        (grid) => commitGridSelectedRef.current(grid),
        // Lấy máy bay theo ID
        (aircraftId) => {
          return activeAircraftsRef.current.current.find(
            (aircraft) => aircraft.id === aircraftId,
          );
        },

        // Lấy userId hiện tại
        () => userRef.current?.userId,
      );

      // Context menu của grid.
      map.on("contextmenu", "grid-fill", handleGridContextMenu);

      map.getCanvas().style.cursor = "crosshair";

      // Báo map đã sẵn sàng -> effect "UPDATE PLACE LABELS" sẽ vẽ các địa điểm
      setMapReady(true);
    };

    // ======================================
    // MAP ERROR
    // ======================================

    const handleError = (event: ErrorEvent) => {
      console.error("Map error:", event.error);
    };

    map.on("load", handleLoad);
    map.on("error", handleError);
    map.on("style.load", () => {
      configureMapLabels(map);
      // setMapLanguage(map, "vi");
    });
    // ======================================
    // CLEANUP
    // ======================================

    return () => {
      disposed = true;
      setMapReady(false);

      map.off("load", handleLoad);
      map.off("error", handleError);

      // Xóa các event đã đăng ký.
      map.off("contextmenu", "grid-fill", handleGridContextMenu);

      cleanupHover?.();
      cleanupEvents?.();
      cleanupAnimation?.();
      playbackRef.current?.stop();
      playbackRef.current = null;
      cleanupLayers?.();

      // Xóa map.
      map.remove();

      if (mapRef.current === map) {
        mapRef.current = null;
      }
    };
  }, []);
  return (
    <div className="relative h-full w-full overflow-hidden">
      <div ref={containerRef} className="h-full w-full bg-gray-100" />
      {!mapReady && <Loading message="Đang tải bản đồ..." />}

      <ExercisePanel
        mapRef={mapRef}
        mapReady={mapReady}
        aircraftList={aircraftList}
      />
    </div>
  );
}
