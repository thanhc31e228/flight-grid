import type {
  Map as MapLibreMap,
  MapMouseEvent,
  GeoJSONSource,
} from "maplibre-gl";

import {
  createLevel2,
  createLevel3,
  emptyGrid,
} from "../../features/grid/grid.factory";

import type {
  GridFeature,
  GridCollection,
} from "../../features/grid/grid.types";

import type { AirCraft, Point } from "../MapTiler/types/map.types";

import type { GridSType } from "../../context/MapContext";

export const GRID_LAYERS = [
  "grid-level-3-fill",
  "grid-level-2-fill",
  "grid-fill",
];

export function registerMapEvents(
  map: MapLibreMap,

  onAddPoint: (aircraftId: string, point: Point) => Promise<number>,

  getSelectedAircraftId: () => string | null,

  getLastPoint: (aircraftId: string) => Point | undefined,

  commitGridSelected: (gridSelected: GridSType) => void,

  getAircraftById: (aircraftId: string) => AirCraft | undefined,

  getCurrentUserId: () => number | undefined,
) {
  let activeParentId: string | null = null;
  let activeChildId: string | null = null;

  let disposed = false;

  // Danh sách aircraft đang thực hiện request thêm point
  const pendingAircrafts = new Set<string>();

  // ======================================
  // GRID SOURCE
  // ======================================

  const setSourceData = (id: string, data: GridCollection) => {
    const source = map.getSource(id) as GeoJSONSource | undefined;

    source?.setData(data);
  };

  const clearLevel3 = () => {
    activeChildId = null;

    setSourceData("grid-level-3", emptyGrid());
  };

  const clearLevel2 = () => {
    activeParentId = null;
    activeChildId = null;

    setSourceData("grid-level-2", emptyGrid());
    setSourceData("grid-level-3", emptyGrid());
  };

  const showLevel2 = (parent: GridFeature) => {
    const parentId = parent.properties.id;

    if (activeParentId === parentId) return;

    activeParentId = parentId;
    activeChildId = null;

    setSourceData("grid-level-2", createLevel2(parent));

    clearLevel3();
  };

  const showLevel3 = (child: GridFeature) => {
    const childId = child.properties.id;

    if (activeChildId === childId) return;

    activeChildId = childId;

    setSourceData("grid-level-3", createLevel3(child));
  };

  // ======================================
  // QUERY FEATURES
  // Chỉ query những layer đang tồn tại
  // ======================================

  const queryFeatures = (event: MapMouseEvent, layers: string[]) => {
    const availableLayers = layers.filter((layerId) => !!map.getLayer(layerId));

    if (availableLayers.length === 0) {
      return [];
    }

    return map.queryRenderedFeatures(event.point, {
      layers: availableLayers,
    });
  };

  // ======================================
  // HOVER
  // ======================================

  const handleMouseMove = (event: MapMouseEvent) => {
    if (disposed || !map.isStyleLoaded()) return;

    const features = queryFeatures(event, GRID_LAYERS);

    const level2 = features.find((f) => f.layer.id === "grid-level-2-fill");

    if (level2) {
      const child = level2 as unknown as GridFeature;

      const parentId = child.properties.parentId ?? null;

      if (activeParentId !== parentId) {
        activeParentId = parentId;

        clearLevel3();
      }

      showLevel3(child);

      map.getCanvas().style.cursor = "pointer";

      return;
    }

    const level1 = features.find((f) => f.layer.id === "grid-fill");

    if (level1) {
      showLevel2(level1 as unknown as GridFeature);

      map.getCanvas().style.cursor = "pointer";

      return;
    }

    clearLevel2();

    map.getCanvas().style.cursor = "crosshair";
  };

  // ======================================
  // CLICK
  // ======================================

  const handleClick = async (event: MapMouseEvent) => {
    if (disposed || !map.isStyleLoaded()) return;

    // Click trúng Place thì không thêm waypoint
    const placeFeatures = queryFeatures(event, ["places-point", "places-name"]);

    if (placeFeatures.length > 0) return;

    // ======================================
    // CHỌN Ô LƯỚI
    // ======================================

    const gridFeatures = queryFeatures(event, ["grid-level-3-fill"]);

    const grid = gridFeatures[0]?.properties;

    if (grid) {
      const centerLng = (Number(grid.east) + Number(grid.west)) / 2;

      const centerLat = (Number(grid.north) + Number(grid.south)) / 2;

      if (
        grid.id != null &&
        Number.isFinite(centerLng) &&
        Number.isFinite(centerLat)
      ) {
        const gridSelected: GridSType = {
          id: String(grid.id),
          lat: centerLat,
          lng: centerLng,
        };

        commitGridSelected(gridSelected);
      }
    }

    // Ctrl + click dùng cho đo đạc
    if (event.originalEvent.ctrlKey) return;

    // Click waypoint có sẵn thì không thêm mới
    const pointFeatures = queryFeatures(event, ["points-layer"]);

    if (pointFeatures.length > 0) return;

    // ======================================
    // LẤY AIRCRAFT ĐANG ĐƯỢC CHỌN
    // ======================================

    const selectedAircraftId = getSelectedAircraftId();

    if (!selectedAircraftId) return;

    const aircraft = getAircraftById(selectedAircraftId);

    if (!aircraft) return;

    // ======================================
    // KIỂM TRA ĐĂNG NHẬP
    // ======================================

    const currentUserId = getCurrentUserId();

    if (currentUserId == null) return;

    // ======================================
    // KIỂM TRA QUYỀN SỞ HỮU
    // ======================================

    if (aircraft.createdBy !== currentUserId) {
      console.warn("Bạn không có quyền thêm point cho máy bay này!");

      return;
    }

    // ======================================
    // KIỂM TRA REQUEST ĐANG XỬ LÝ
    // ======================================

    if (pendingAircrafts.has(selectedAircraftId)) {
      console.warn(`Tốp ${selectedAircraftId} đang cập nhật point!`);

      return;
    }

    // ======================================
    // TẠO POINT
    // ======================================

    const lastPoint = getLastPoint(selectedAircraftId);

    const gridId = gridFeatures[0]?.properties?.id;

    const point: Point = {
      lng: event.lngLat.lng,
      lat: event.lngLat.lat,

      appearanceTime: lastPoint?.appearanceTime ?? aircraft.appearanceTime,

      coordinateGridId: gridId != null ? String(gridId) : undefined,
    };

    // ======================================
    // THÊM POINT
    // ======================================

    pendingAircrafts.add(selectedAircraftId);

    try {
      const pointCount = await onAddPoint(selectedAircraftId, point);

      if (disposed) return;

      if (pointCount <= 0) {
        console.warn(`Không thể thêm point cho tốp ${selectedAircraftId}!`);

        return;
      }

      console.debug(
        `[ADD_POINT] Aircraft: ${selectedAircraftId}`,
        `Points: ${pointCount}`,
      );
    } catch (error) {
      if (disposed) return;

      console.error("[ADD_POINT ERROR]", error);
    } finally {
      pendingAircrafts.delete(selectedAircraftId);
    }
  };

  // ======================================
  // REGISTER EVENTS
  // ======================================

  map.on("mousemove", handleMouseMove);
  map.on("click", handleClick);

  // ======================================
  // CLEANUP
  // ======================================

  return () => {
    disposed = true;

    map.off("mousemove", handleMouseMove);
    map.off("click", handleClick);

    pendingAircrafts.clear();
  };
}
