import type { Map as MapLibreMap } from "maplibre-gl";

import { EMPTY_FEATURE_COLLECTION, SOURCE } from "./constants";
import { addWaypointImages } from "./index";

const LOST_ICON = "waypoint-lost";

// Tạo ký hiệu mất dấu gồm 2 vạch song song
function addLostWaypointImage(map: MapLibreMap) {
  if (map.hasImage(LOST_ICON)) return;

  const size = 64;
  const image = new ImageData(size, size);

  // Khoảng cách có dấu tới hình chữ nhật
  const rectDistance = (
    x: number,
    y: number,
    centerX: number,
    centerY: number,
  ) => {
    const dx = Math.abs(x - centerX) - 21;
    const dy = Math.abs(y - centerY) - 3;

    return (
      Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) +
      Math.min(Math.max(dx, dy), 0)
    );
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const distance = Math.min(
        rectDistance(x, y, 32, 32),
        rectDistance(x, y, 32, 20),
      );

      const alpha = Math.max(0, Math.min(1, 0.75 - distance / 8));

      const index = (y * size + x) * 4;

      image.data[index] = 255;
      image.data[index + 1] = 255;
      image.data[index + 2] = 255;
      image.data[index + 3] = Math.round(alpha * 255);
    }
  }

  map.addImage(LOST_ICON, image, {
    sdf: true,
  });
}

export function addWaypointLayers(map: MapLibreMap) {
  addWaypointImages(map);

  // Thêm icon mất dấu
  addLostWaypointImage(map);

  map.addSource(SOURCE.points, {
    type: "geojson",
    data: EMPTY_FEATURE_COLLECTION,
  });

  // Vòng lan cảnh báo 1
  map.addLayer({
    id: "waypoint-pulse-1",
    type: "circle",
    source: SOURCE.points,

    // Không cảnh báo nếu đã mất dấu
    filter: [
      "all",
      ["==", ["get", "isLast"], true],
      ["!=", ["get", "isLost"], true],
    ],

    paint: {
      "circle-radius": 8,
      "circle-color": "#ff0000",
      "circle-opacity": 0,
      "circle-stroke-color": "#ff2525",
      "circle-stroke-width": 2,
      "circle-stroke-opacity": 0,
    },
  });

  // Vòng lan cảnh báo 2
  map.addLayer({
    id: "waypoint-pulse-2",
    type: "circle",
    source: SOURCE.points,

    filter: [
      "all",
      ["==", ["get", "isLast"], true],
      ["!=", ["get", "isLost"], true],
    ],

    paint: {
      "circle-radius": 8,
      "circle-color": "#ff0000",
      "circle-opacity": 0,
      "circle-stroke-color": "#ff2525",
      "circle-stroke-width": 2,
      "circle-stroke-opacity": 0,
    },
  });

  map.addLayer({
    id: "points-layer",
    type: "symbol",
    source: SOURCE.points,

    layout: {
      "icon-image": [
        "case",

        // Ưu tiên ký hiệu mất dấu tại point cuối
        [
          "all",
          ["==", ["get", "isLast"], true],
          ["==", ["get", "isLost"], true],
        ],
        LOST_ICON,

        ["==", ["get", "isFirst"], true],
        "waypoint-circle",

        ["==", ["get", "isLast"], true],
        "waypoint-plane",

        "waypoint-tick",
      ],

      "icon-size": [
        "case",

        [
          "all",
          ["==", ["get", "isLast"], true],
          ["==", ["get", "isLost"], true],
        ],
        0.3,

        ["==", ["get", "isFirst"], true],
        0.5,

        ["==", ["get", "isLast"], true],
        0.4,

        0.4,
      ],

      "icon-rotate": [
        "case",

        // Góc xoay ký hiệu mất dấu
        [
          "all",
          ["==", ["get", "isLast"], true],
          ["==", ["get", "isLost"], true],
        ],
        ["coalesce", ["get", "lostRotate"], 0],

        // Góc xoay máy bay
        ["==", ["get", "isLast"], true],
        ["get", "planeRotate"],

        // Góc xoay vạch thông thường
        ["get", "tickRotate"],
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

  // Thời gian xuất hiện tại từng điểm
  map.addLayer({
    id: "points-label",
    type: "symbol",
    source: SOURCE.points,

    filter: ["==", ["get", "isShowTime"], true],

    layout: {
      "text-field": ["get", "displayTime"],

      "text-size": [
        "interpolate",
        ["linear"],
        ["zoom"],
        4,
        9,
        8,
        10,
        12,
        11,
        16,
        12,
      ],

      "text-offset": [0, 0.8],
      "text-anchor": "top",

      "text-letter-spacing": 0.03,
      "text-rotation-alignment": "viewport",
      "text-pitch-alignment": "viewport",
      "text-allow-overlap": true,
    },

    paint: {
      "text-color": ["get", "color"],
      "text-opacity": 1,
      "text-halo-color": "#ffffff",
      "text-halo-width": 1.2,
      "text-halo-blur": 0,
    },
  });
}
