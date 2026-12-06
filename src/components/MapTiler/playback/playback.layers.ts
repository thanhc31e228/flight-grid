import type { Map as MapLibreMap, GeoJSONSource, Marker } from "maplibre-gl";
import type { AircraftFrame, ExerciseEntry } from "./playback.types";
import {
  getTickRotation,
  getLostRotation,
} from "../../map/layers/waypoint.rotation";
import { createAnchorMarker } from "../../map/layers";
import {
  buildFirstWaypointHtml,
  getAircraftLabelDirection,
} from "../../map/layers/first-waypoint.label";
import { AirCraft } from "../types/map.types";
import { formatExercisePointTime } from "../../map/layers/waypoint-time";
const A = "aircraft-playback-source",
  T = "aircraft-playback-trail-source";
const W = "aircraft-playback-points-source";
const WL = "playback-points-layer",
  WT = "playback-points-label";
const AL = "aircraft-playback-layer",
  TL = "aircraft-playback-trail-layer";
const empty = (): GeoJSON.FeatureCollection => ({
  type: "FeatureCollection",
  features: [],
});
const playbackFirstWaypointMarkers = new Map<string, Marker>();
function updatePlaybackFirstWaypointLabels(
  map: MapLibreMap,
  frames: AircraftFrame[],
  aircrafts: ReadonlyMap<string, AirCraft>,
  waypoints: ReadonlyMap<string, GeoJSON.Feature<GeoJSON.Point>[]>,
) {
  const activeIds = new Set<string>();

  for (const frame of frames) {
    // Chưa đến thời gian xuất hiện thì không hiển thị
    if (frame.status === "waiting") continue;

    const aircraft = aircrafts.get(frame.id);

    const firstPoint = aircraft?.points[0];

    if (!aircraft || !firstPoint) continue;

    activeIds.add(frame.id);

    const lngLat: [number, number] = [firstPoint.lng, firstPoint.lat];

    let marker = playbackFirstWaypointMarkers.get(frame.id);

    if (!marker) {
      marker = createAnchorMarker(map, lngLat);

      playbackFirstWaypointMarkers.set(frame.id, marker);
    }

    marker.setLngLat(lngLat);

    // Lấy thời gian xuất hiện đã tính từ ExerciseEntry
    const startOffset = Number(
      waypoints.get(frame.id)?.[0]?.properties?.startOffset ?? 0,
    );

    const html = buildFirstWaypointHtml(
      aircraft,
      firstPoint,
      getAircraftLabelDirection(firstPoint.lng),

      {
        mode: "exercise",

        startOffsets: new Map<string, number>([[aircraft.id, startOffset]]),
      },
    );

    const element = marker.getElement();

    // Chỉ cập nhật khi nội dung thay đổi
    if (element.dataset.labelHtml !== html) {
      element.innerHTML = html;

      element.dataset.labelHtml = html;
    }
  }

  // Xóa label nếu tua về trước thời điểm xuất hiện
  playbackFirstWaypointMarkers.forEach((marker, id) => {
    if (activeIds.has(id)) return;

    marker.remove();

    playbackFirstWaypointMarkers.delete(id);
  });
}
export function addPlaybackLayer(map: MapLibreMap) {
  if (map.getLayer("playback-first-waypoint-label")) {
    map.removeLayer("playback-first-waypoint-label");
  }
  for (const id of [A, T, W])
    if (!map.getSource(id))
      map.addSource(id, { type: "geojson", tolerance: 0, data: empty() });
  if (!map.getLayer(TL))
    map.addLayer({
      id: TL,
      type: "line",
      source: T,
      layout: { "line-cap": "round", "line-join": "round" },
      paint: { "line-color": ["get", "color"], "line-width": 2 },
    });

  if (!map.getLayer(WL))
    map.addLayer({
      id: WL,
      type: "symbol",
      source: W,

      // Không vẽ vạch thông thường tại điểm mất dấu
      filter: ["!=", ["get", "isLost"], true],
      layout: {
        "icon-image": [
          "case",
          ["get", "isFirst"],
          "waypoint-circle",
          "waypoint-tick",
        ],
        "icon-size": ["case", ["get", "isFirst"], 0.5, 0.4],
        "icon-rotate": ["get", "tickRotate"],
        "icon-rotation-alignment": "map",
        "icon-allow-overlap": true,
        "icon-ignore-placement": true,
      },
      paint: { "icon-color": ["get", "color"] },
    });
  if (!map.getLayer(WT))
    map.addLayer({
      id: WT,
      type: "symbol",
      source: W,
      filter: ["==", ["get", "isShowTime"], true],
      layout: {
        "text-field": ["get", "displayTime"],
        "text-size": 8,
        "text-offset": [0, 0.5],
        "text-anchor": "top",
        "text-allow-overlap": true,
      },
      paint: {
        "text-color": ["get", "color"],
        "text-halo-color": "#032b19",
        "text-halo-width": 0.5,
      },
    });
  for (const id of ["playback-pulse-1", "playback-pulse-2"]) {
    if (map.getLayer(id)) continue;

    map.addLayer({
      id,
      type: "circle",
      source: A,

      filter: [
        "all",
        ["!=", ["get", "isLost"], true],
        ["in", ["get", "id"], ["literal", []]],
      ],

      paint: {
        "circle-radius": 4,
        "circle-color": "#ff0000",
        "circle-opacity": 0,
        "circle-stroke-color": "#ff2525",
        "circle-stroke-width": 2,
        "circle-stroke-opacity": 0,
      },
    });
  }
  if (!map.getLayer(AL))
    map.addLayer({
      id: AL,
      type: "symbol",
      source: A,

      layout: {
        // Chọn icon theo trạng thái máy bay
        "icon-image": [
          "case",
          ["==", ["get", "isLost"], true],
          "waypoint-lost",
          "waypoint-plane",
        ],

        // Kích thước ký hiệu mất dấu giống chế độ Live
        "icon-size": ["case", ["==", ["get", "isLost"], true], 0.3, 0.4],

        // Xoay ký hiệu theo hướng tiếp tuyến cuối
        "icon-rotate": [
          "case",
          ["==", ["get", "isLost"], true],
          ["get", "lostRotate"],
          ["get", "bearing"],
        ],

        "icon-rotation-alignment": "map",
        "icon-allow-overlap": true,
        "icon-ignore-placement": true,
        "icon-anchor": "center",
      },

      paint: {
        "icon-color": ["get", "color"],
      },
    });
}
export function updatePlaybackFrames(
  map: MapLibreMap,
  frames: AircraftFrame[],
  waypoints: ReadonlyMap<string, GeoJSON.Feature<GeoJSON.Point>[]> = new Map(),
  aircrafts: ReadonlyMap<string, AirCraft> = new Map(),
) {
  const aircraft = empty();
  const trail = empty();
  const reached = empty();

  for (const f of frames) {
    // Chưa xuất hiện thì không vẽ
    if (f.status === "waiting") continue;

    // Máy bay hoàn thành đường bay => mất dấu
    const isLost = f.status === "completed";

    const aircraftInfo = aircrafts.get(f.id);

    const aircraftWaypoints = waypoints.get(f.id) ?? [];

    // ======================================
    // CÁC POINT ĐÃ ĐI QUA
    // ======================================

    const reachedPoints = aircraftWaypoints.slice(0, f.currentPointIndex + 1);

    reachedPoints.forEach((feature, index) => {
      const isLastPoint = index === aircraftWaypoints.length - 1;

      reached.features.push({
        ...feature,

        properties: {
          ...feature.properties,

          // Chỉ ẩn vạch thông thường tại point cuối
          // khi máy bay thực sự đã mất dấu
          isLost: isLost && isLastPoint,
        },
      });
    });

    // ======================================
    // VỊ TRÍ HIỂN THỊ MÁY BAY
    // ======================================

    const currentPoint = isLost
      ? aircraftInfo?.points.at(-1)
      : aircraftInfo?.points[f.currentPointIndex];

    // Khi mất dấu luôn giữ ký hiệu tại point cuối
    const position = isLost ? (currentPoint ?? f.position) : f.position;

    // ======================================
    // GÓC XOAY KÝ HIỆU MẤT DẤU
    // ======================================

    const lostRotate = isLost
      ? f.trail.length >= 2
        ? getLostRotation(f.trail)
        : getLostRotation(
            (aircraftInfo?.points ?? []).map((point): [number, number] => [
              point.lng,
              point.lat,
            ]),
          )
      : 0;

    // ======================================
    // ICON MÁY BAY / KÝ HIỆU MẤT DẤU
    // ======================================

    // Kể cả completed và visible = false,
    // vẫn giữ ký hiệu mất dấu trên bản đồ
    if ((f.visible || isLost) && position) {
      aircraft.features.push({
        type: "Feature",

        properties: {
          id: f.id,

          aircraftId: f.id,

          color: f.color,

          bearing: f.bearing,

          isLast: true,

          // Trạng thái mất dấu
          isLost,

          lostRotate,

          status: isLost ? "LOST" : "ACTIVE",

          coordinateGridId: currentPoint?.coordinateGridId ?? "",

          speed: isLost ? 0 : (aircraftInfo?.speed ?? null),
        },

        geometry: {
          type: "Point",

          coordinates: [position.lng, position.lat],
        },
      });
    }

    // ======================================
    // ĐƯỜNG BAY ĐÃ ĐI QUA
    // ======================================

    if (f.trail.length >= 2) {
      trail.features.push({
        type: "Feature",

        properties: {
          id: f.id,
          color: f.color,
        },

        geometry: {
          type: "LineString",
          coordinates: f.trail,
        },
      });
    }
  }

  // ======================================
  // CẬP NHẬT SOURCE
  // ======================================

  (map.getSource(W) as GeoJSONSource | undefined)?.setData(reached);

  (map.getSource(A) as GeoJSONSource | undefined)?.setData(aircraft);

  (map.getSource(T) as GeoJSONSource | undefined)?.setData(trail);

  updatePlaybackFirstWaypointLabels(map, frames, aircrafts, waypoints);
}
export function clearPlaybackAircraft(map: MapLibreMap) {
  (map.getSource(A) as GeoJSONSource | undefined)?.setData(empty());
}
export function clearPlaybackTrail(map: MapLibreMap) {
  (map.getSource(T) as GeoJSONSource | undefined)?.setData(empty());

  (map.getSource(W) as GeoJSONSource | undefined)?.setData(empty());

  playbackFirstWaypointMarkers.forEach((marker) => {
    marker.remove();
  });

  playbackFirstWaypointMarkers.clear();
}
export function setOriginalRouteVisible(map: MapLibreMap, visible: boolean) {
  for (const id of ["route-line", "route-line-hover", "route-line-hitbox"])
    if (map.getLayer(id))
      map.setLayoutProperty(id, "visibility", visible ? "visible" : "none");
}
export function setWaypointMarkersVisible(
  map: MapLibreMap,
  visible: boolean,
  ids = [
    "points-layer",
    "points-label",
    "waypoint-pulse-1",
    "waypoint-pulse-2",
  ],
) {
  for (const id of ids)
    if (map.getLayer(id))
      map.setLayoutProperty(id, "visibility", visible ? "visible" : "none");
}

// Catmull-Rom passes through every original waypoint.
export function buildPlaybackWaypoints(entries: ExerciseEntry[]) {
  const result = new Map<string, GeoJSON.Feature<GeoJSON.Point>[]>();

  for (const { aircraft, startOffset = 0 } of entries) {
    const points = aircraft.points;

    const coords = points.map((p): [number, number] => [p.lng, p.lat]);

    result.set(
      String(aircraft.id),

      points.map((point, i): GeoJSON.Feature<GeoJSON.Point> => {
        // Chỉ hiển thị thời gian tại point STT 3, 5, 7...
        // Point đầu tiên đã có Marker riêng
        const isShowTime = i >= 2 && i % 2 === 0;

        // Tính thời gian kể từ lúc bắt đầu bài tập
        const displayTime = formatExercisePointTime(startOffset, i);

        return {
          type: "Feature",

          geometry: {
            type: "Point",
            coordinates: coords[i],
          },

          properties: {
            id: String(aircraft.id),

            aircraftId: String(aircraft.id),

            color: aircraft.color ?? "red",

            isFirst: i === 0,
            // Bắt buộc có để label point đầu đọc được
            startOffset,
            isLast: i === points.length - 1,

            tickRotate: getTickRotation(coords, i),

            isShowTime,

            // Giữ dữ liệu giờ gốc
            appearanceTime: point.appearanceTime ?? "",

            // Thời gian hiển thị trong bài tập
            displayTime,

            coordinateGridId: point.coordinateGridId ?? "",

            speed: aircraft.speed ?? null,
          },
        };
      }),
    );
  }

  return result;
}
