import type { Feature, LineString, Point } from "geojson";
import type { Map as MapLibreMap } from "maplibre-gl";

import type { AirCraft } from "../../MapTiler/types/map.types";
import { smoothLine } from "../../MapTiler/utils/smooth-line";
import { SOURCE, type LngLat } from "./constants";
import { updateFirstWaypointLabels } from "./first-waypoint.label";
import { getGeoJSONSource, toFeatureCollection } from "./helpers";
import {
  getLostRotation,
  getPlaneRotation,
  getTickRotation,
} from "./waypoint.rotation";
import {
  DEFAULT_TIME_OPTIONS,
  getExercisePointTime,
  WaypointTimeOptions,
} from "./waypoint-time";

// Cache route-waypoint data theo map.
const waypointDataCache = new WeakMap<MapLibreMap, string>();

// Cache đường đã smooth theo map + aircraft.
const routeGeometryCache = new WeakMap<
  MapLibreMap,
  Map<string, { signature: string; coordinates: LngLat[] }>
>();

/** Xóa toàn bộ cache của một map (gọi khi cleanup). */
export function clearWaypointCaches(map: MapLibreMap) {
  waypointDataCache.delete(map);
  routeGeometryCache.delete(map);
}

function getRouteCache(map: MapLibreMap) {
  let cache = routeGeometryCache.get(map);

  if (!cache) {
    cache = new Map();
    routeGeometryCache.set(map, cache);
  }

  return cache;
}

function getSmoothedRoute(
  map: MapLibreMap,
  aircraftId: string,
  coordinates: LngLat[],
): LngLat[] {
  const cache = getRouteCache(map);
  const signature = JSON.stringify(coordinates);
  const cached = cache.get(aircraftId);

  if (cached?.signature === signature) {
    return cached.coordinates;
  }

  const smoothed = smoothLine(coordinates, 1.0, 24);

  cache.set(aircraftId, { signature, coordinates: smoothed });

  return smoothed;
}

/** Xóa cache đường smooth của aircraft đã bị loại bỏ. */
function pruneRouteCache(map: MapLibreMap, aircrafts: AirCraft[]) {
  const activeIds = new Set(aircrafts.map((aircraft) => aircraft.id));
  const cache = getRouteCache(map);

  cache.forEach((_, aircraftId) => {
    if (!activeIds.has(aircraftId)) {
      cache.delete(aircraftId);
    }
  });
}

function addMinutesToTime(time: string, minutes: number): string {
  const hours = Number(time.slice(0, 2));
  const mins = Number(time.slice(2, 4));

  const total = (hours * 60 + mins + minutes) % 1440;

  return (
    String(Math.floor(total / 60)).padStart(2, "0") +
    String(total % 60).padStart(2, "0")
  );
}

function buildPointFeatures(
  aircraft: AirCraft,
  coordinates: LngLat[],
  options: WaypointTimeOptions,
  routeCoordinates: LngLat[],
): Feature<Point>[] {
  const firstPointTime = aircraft.points[0]?.appearanceTime ?? "";

  return aircraft.points.map((point, index): Feature<Point> => {
    const isFirst = index === 0;

    const isLast = index === aircraft.points.length - 1;

    // Chỉ point cuối cùng được hiển thị ký hiệu mất dấu
    const isLost = isLast && aircraft.status === "LOST";

    const isShowTime = index >= 2 && index % 2 === 0;

    const appearanceTime = isShowTime
      ? addMinutesToTime(firstPointTime, index / 2)
      : "";

    const displayTime = !isShowTime
      ? ""
      : options.mode === "exercise"
        ? getExercisePointTime(aircraft.id, index, options)
        : appearanceTime;

    return {
      type: "Feature",

      properties: {
        name: `${aircraft.id} - ${index + 1}`,

        id: aircraft.id,

        coordinateGridId:
          point.coordinateGridId ?? `${aircraft.id} - ${index + 1}`,

        aircraftId: aircraft.id,

        color: aircraft.color,

        isFirst,
        isLast,
        isLost,

        status: aircraft.status ?? "ACTIVE",

        isShowTime,

        aircraftCode: aircraft.aircraftCode ?? "",

        altitude: aircraft.altitude ?? "",

        appearanceTime,

        displayTime,

        tickRotate: getTickRotation(coordinates, index),

        planeRotate: getPlaneRotation(coordinates, index),

        lostRotate: isLost ? getLostRotation(routeCoordinates) : 0,

        speed: aircraft.speed,
      },

      geometry: {
        type: "Point",

        coordinates: [point.lng, point.lat],
      },
    };
  });
}

export function updateWaypoints(
  map: MapLibreMap,
  aircrafts: AirCraft[],
  setAircraftSelected: (aircraftSelected: AirCraft | null) => void,
  options: WaypointTimeOptions = DEFAULT_TIME_OPTIONS,
) {
  const pointsSource = getGeoJSONSource(map, SOURCE.points);
  const routeSource = getGeoJSONSource(map, SOURCE.route);
  const aircraftSource = getGeoJSONSource(map, SOURCE.aircraft);

  if (!pointsSource || !routeSource || !aircraftSource) {
    return;
  }

  // Cache phải bao gồm cả mode và thời gian xuất hiện.
  // Khi người dùng sửa startOffset thì label phải cập nhật.
  const signature = JSON.stringify({
    aircrafts,
    mode: options.mode,
    startOffsets: aircrafts.map((aircraft) => [
      aircraft.id,
      options.startOffsets?.get(aircraft.id) ?? 0,
    ]),
  });

  if (waypointDataCache.get(map) === signature) {
    return;
  }

  waypointDataCache.set(map, signature);

  pruneRouteCache(map, aircrafts);

  const pointFeatures: Feature<Point>[] = [];
  const aircraftFeatures: Feature<Point>[] = [];
  const routeFeatures: Feature<LineString>[] = [];

  aircrafts.forEach((aircraft) => {
    const coordinates = aircraft.points.map(
      (point): LngLat => [point.lng, point.lat],
    );

    if (coordinates.length === 0) return;

    // Tính đường smooth một lần để dùng chung
    const routeCoordinates =
      coordinates.length >= 2
        ? getSmoothedRoute(map, aircraft.id, coordinates)
        : coordinates;

    pointFeatures.push(
      ...buildPointFeatures(aircraft, coordinates, options, routeCoordinates),
    );

    aircraftFeatures.push({
      type: "Feature",

      properties: {
        type: "aircraft",
        name: aircraft.id,
        color: aircraft.color,
        status: aircraft.status ?? "ACTIVE",
      },

      geometry: {
        type: "Point",
        coordinates: coordinates[coordinates.length - 1],
      },
    });

    if (coordinates.length >= 2) {
      routeFeatures.push({
        type: "Feature",

        properties: {
          color: aircraft.color,
          aircraftId: aircraft.id,
        },

        geometry: {
          type: "LineString",
          coordinates: routeCoordinates,
        },
      });
    }
  });

  pointsSource.setData(toFeatureCollection(pointFeatures));

  routeSource.setData(toFeatureCollection(routeFeatures));

  aircraftSource.setData(toFeatureCollection(aircraftFeatures));

  updateFirstWaypointLabels(map, aircrafts, setAircraftSelected, options);
}
