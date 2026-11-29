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
import { aircraftService } from "../../services/aircraft.service";

export const GRID_LAYERS = [
  "grid-level-3-fill",
  "grid-level-2-fill",
  "grid-fill",
];

export function registerMapEvents(
  map: MapLibreMap,
  onAddPoint: (aircraftId: string, point: Point) => number,
  getSelectedAircraftId: () => string | null,
  getLastPoint: (aircraftId: string) => Point | undefined,
  commitGridSelected: (gridSelected: GridSType) => void,

  // Bổ sung 2 callback
  getAircraftById: (aircraftId: string) => AirCraft | undefined,
  getCurrentUserId: () => number | undefined,
) {
  let activeParentId: string | null = null;
  let activeChildId: string | null = null;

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
  // HOVER
  // ======================================

  const handleMouseMove = (event: MapMouseEvent) => {
    const features = map.queryRenderedFeatures(event.point, {
      layers: GRID_LAYERS,
    });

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

  const handleClick = (event: MapMouseEvent) => {
    if (!map.isStyleLoaded()) return;

    // Click trúng Place thì không thêm waypoint
    const placeFeatures = map.queryRenderedFeatures(event.point, {
      layers: ["places-point", "places-name"],
    });

    if (placeFeatures.length > 0) return;

    // Lấy ID ô lưới cấp 3
    const gridFeatures = map.queryRenderedFeatures(event.point, {
      layers: ["grid-level-3-fill"],
    });

    const grid = gridFeatures[0]?.properties;

    if (grid) {
      const centerLng = (grid.east + grid.west) / 2;
      const centerLat = (grid.north + grid.south) / 2;

      const gridSelected = {
        id: gridFeatures[0]?.properties?.id,
        lat: centerLat,
        lng: centerLng,
      };

      commitGridSelected(gridSelected);
    }

    // Ctrl + click dùng cho đo đạc
    if (event.originalEvent.ctrlKey) return;

    // Click vào waypoint có sẵn thì không tạo waypoint mới
    const pointFeatures = map.queryRenderedFeatures(event.point, {
      layers: ["points-layer"],
    });

    if (pointFeatures.length > 0) return;

    // Lấy máy bay đang được chọn
    const selectedAircraftId = getSelectedAircraftId();

    if (!selectedAircraftId) return;

    const aircraft = getAircraftById(selectedAircraftId);

    if (!aircraft) return;

    // Lấy ID người dùng hiện tại
    const currentUserId = getCurrentUserId();

    if (currentUserId == null) return;

    // ======================================
    // KIỂM TRA QUYỀN SỞ HỮU MÁY BAY
    // ======================================

    if (aircraft.createdBy !== currentUserId) {
      console.warn("Bạn không có quyền thêm point cho máy bay này!");
      return;
    }

    // Lấy point cuối cùng
    const lastPoint = getLastPoint(selectedAircraftId);

    if (!lastPoint) return;

    const gridId = gridFeatures[0]?.properties?.id;

    const point: Point = {
      lng: event.lngLat.lng,
      lat: event.lngLat.lat,
      appearanceTime: lastPoint.appearanceTime,
      coordinateGridId: gridId != null ? String(gridId) : undefined,
    };

    // Gửi WebSocket
    const success = aircraftService.addPoint(aircraft, point, currentUserId);

    if (!success) return;

    // Cập nhật point trên bản đồ local
    onAddPoint(selectedAircraftId, point);
  };

  map.on("mousemove", handleMouseMove);
  map.on("click", handleClick);

  // ======================================
  // CLEANUP
  // ======================================

  return () => {
    map.off("mousemove", handleMouseMove);
    map.off("click", handleClick);
  };
}
