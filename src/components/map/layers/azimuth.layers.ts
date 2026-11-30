import type { Map as MapLibreMap } from "maplibre-gl";

import { createAzimuth } from "../../../features/grid/azimuth.factory";
import { LngLat } from "./index";
import { byZoom } from "./layer.utils";

// prettier-ignore
const AZIMUTH_STYLE = {
  circle: "#64748b",
  tick: "#64748b",
  degree: "#075985",
  mil: "#b45309",
  halo: "#ffffff",
} as const;

const AZIMUTH_TEXT_SIZE = byZoom(4, 8, 8, 9, 12, 11, 16, 12);

const AZIMUTH_MIL_TEXT_SIZE = byZoom(4, 7, 8, 8, 12, 9, 16, 10);

const AZIMUTH_LAYER_IDS = [
  "azimuth-circle",
  "azimuth-ticks",
  "azimuth-labels",
  "azimuth-mil-labels",
];

// Vòng tròn phương vị
export function addAzimuthLayers(
  map: MapLibreMap,
  center: LngLat,
  radiusKm = 20,
) {
  const data = createAzimuth(center, radiusKm, 6);

  map.addSource("azimuth-circle-source", {
    type: "geojson",
    data: data.circle,
  });

  map.addLayer(
    {
      id: "azimuth-circle",
      type: "line",
      source: "azimuth-circle-source",
      paint: {
        "line-color": AZIMUTH_STYLE.circle,
        "line-width": 1,
        "line-opacity": 0.65,
      },
    },
    "route-line",
  );

  map.addSource("azimuth-ticks-source", {
    type: "geojson",
    data: data.ticks,
  });

  map.addLayer(
    {
      id: "azimuth-ticks",
      type: "line",
      source: "azimuth-ticks-source",
      paint: {
        "line-color": AZIMUTH_STYLE.tick,

        "line-width": ["case", ["==", ["get", "major"], true], 1.5, 0.7],

        "line-opacity": ["case", ["==", ["get", "major"], true], 0.85, 0.45],
      },
    },
    "route-line",
  );

  map.addSource("azimuth-labels-source", {
    type: "geojson",
    data: data.labels,
  });

  const labelLayout = {
    "text-anchor": "center",
    "text-allow-overlap": false,
    "text-ignore-placement": false,
    "text-padding": 3,
  } as const;
  // Nhãn độ (°)
  map.addLayer(
    {
      id: "azimuth-labels",
      type: "symbol",
      source: "azimuth-labels-source",
      filter: ["==", ["get", "kind"], "deg"],
      layout: {
        ...labelLayout,

        "text-size": AZIMUTH_TEXT_SIZE,

        "text-field": ["concat", ["to-string", ["get", "degree"]], "°"],

        "text-font": ["Open Sans Semibold"],
      },

      paint: {
        "text-color": AZIMUTH_STYLE.degree,
        "text-halo-color": AZIMUTH_STYLE.halo,
        "text-halo-width": 1.2,
        "text-halo-blur": 0.3,
      },
    },
    "route-line",
  );

  // Nhãn mil
  map.addLayer(
    {
      id: "azimuth-mil-labels",
      type: "symbol",
      source: "azimuth-labels-source",
      filter: ["==", ["get", "kind"], "mil"],
      layout: {
        ...labelLayout,

        "text-size": AZIMUTH_MIL_TEXT_SIZE,
        "text-field": ["get", "label"],
        "text-font": ["Open Sans Regular"],
      },

      paint: {
        "text-color": AZIMUTH_STYLE.mil,
        "text-halo-color": AZIMUTH_STYLE.halo,
        "text-halo-width": 1,
        "text-halo-blur": 0.3,
      },
    },
    "route-line",
  );
}

/** Ẩn/hiện vòng tròn phương vị. */
export function toggleAzimuthLayers(map: MapLibreMap, visible: boolean) {
  const visibility = visible ? "visible" : "none";

  AZIMUTH_LAYER_IDS.forEach((id) => {
    if (map.getLayer(id)) {
      map.setLayoutProperty(id, "visibility", visibility);
    }
  });
}
