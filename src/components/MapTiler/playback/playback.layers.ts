import type { Map as MapLibreMap, GeoJSONSource, Marker } from "maplibre-gl";
import type { AircraftFrame, ExerciseEntry } from "./playback.types";
import { getTickRotation } from "../../map/layers/waypoint.rotation";
import { createAnchorMarker } from "../../map/layers";
import {
  buildFirstWaypointHtml,
  getAircraftLabelDirection,
} from "../../map/layers/first-waypoint.label";
import { AirCraft } from "../types/map.types";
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
) {
  const activeIds = new Set<string>();

  for (const frame of frames) {
    // Chưa đến giờ xuất hiện thì không hiển thị label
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

    const html = buildFirstWaypointHtml(
      aircraft,
      firstPoint,
      getAircraftLabelDirection(firstPoint.lng),
    );

    const element = marker.getElement();

    // Không rebuild DOM liên tục mỗi frame
    if (element.dataset.labelHtml !== html) {
      element.innerHTML = html;
      element.dataset.labelHtml = html;
    }
  }

  // Xóa label khi tua về trước thời điểm xuất hiện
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
        "text-field": ["get", "appearanceTime"],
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

      filter: ["in", ["get", "id"], ["literal", []]],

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
        "icon-image": "waypoint-plane",
        "icon-size": 0.4,
        "icon-rotate": ["get", "bearing"],
        "icon-rotation-alignment": "map",
        "icon-allow-overlap": true,
        "icon-ignore-placement": true,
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
  const aircraft = empty(),
    trail = empty(),
    reached = empty();
  for (const f of frames) {
    if (f.status !== "waiting") {
      reached.features.push(
        ...(waypoints.get(f.id) ?? []).slice(0, f.currentPointIndex + 1),
      );
    }
    const aircraftInfo = aircrafts.get(f.id);

    const currentPoint = aircraftInfo?.points[f.currentPointIndex];
    if (f.visible && f.position)
      aircraft.features.push({
        type: "Feature",
        properties: {
          id: f.id,
          aircraftId: f.id,
          color: f.color,
          bearing: f.bearing,

          isLast: true,

          coordinateGridId: currentPoint?.coordinateGridId ?? "",

          speed: aircraftInfo?.speed ?? null,
        },
        geometry: {
          type: "Point",
          coordinates: [f.position.lng, f.position.lat],
        },
      });
    if (f.trail.length >= 2)
      trail.features.push({
        type: "Feature",
        properties: { id: f.id, color: f.color },
        geometry: { type: "LineString", coordinates: f.trail },
      });
  }
  (map.getSource(W) as GeoJSONSource | undefined)?.setData(reached);
  (map.getSource(A) as GeoJSONSource | undefined)?.setData(aircraft);
  (map.getSource(T) as GeoJSONSource | undefined)?.setData(trail);
  updatePlaybackFirstWaypointLabels(map, frames, aircrafts);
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
  for (const { aircraft } of entries) {
    const points = aircraft.points;
    const coords = points.map((p): [number, number] => [p.lng, p.lat]);
    const raw = points[0]?.appearanceTime ?? aircraft.appearanceTime ?? "";
    const hour = Number(raw.slice(0, 2)),
      minute = Number(raw.slice(2, 4));
    const valid = /^\d{4}$/.test(raw) && hour < 24 && minute < 60;
    result.set(
      String(aircraft.id),
      points.map((_, i): GeoJSON.Feature<GeoJSON.Point> => {
        const total = (hour * 60 + minute + Math.floor(i / 2)) % 1440;
        return {
          type: "Feature",
          geometry: { type: "Point", coordinates: coords[i] },
          properties: {
            id: String(aircraft.id),
            color: aircraft.color ?? "red",
            isFirst: i === 0,
            tickRotate: getTickRotation(coords, i),
            isShowTime: valid && i >= 2 && i % 2 === 0,
            appearanceTime: valid
              ? String(Math.floor(total / 60)).padStart(2, "0") +
                String(total % 60).padStart(2, "0")
              : "",
            aircraftId: String(aircraft.id),

            coordinateGridId: points[i].coordinateGridId ?? "",

            isLast: i === points.length - 1,

            speed: aircraft.speed ?? null,
          },
        };
      }),
    );
  }
  return result;
}
