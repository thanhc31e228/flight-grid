import type {
  Map as MapLibreMap,
  GeoJSONSource,
  MapLayerMouseEvent,
} from "maplibre-gl";

import type { Feature, FeatureCollection, Point } from "geojson";

import { SOURCE, Place } from "./index";

const LAYER = {
  pulse: "places-pulse",
  point: "places-point",
  core: "places-core",
  name: "places-name",
  phone: "places-phone",
} as const;

type PlaceHandlers = {
  click: (event: MapLayerMouseEvent) => void;
  enter: () => void;
  leave: () => void;
};

const placeHandlers = new WeakMap<MapLibreMap, PlaceHandlers>();

const CLICKABLE_LAYERS = [LAYER.point, LAYER.name];

/* =========================================
   SOURCE
========================================= */

export function addPlaces(map: MapLibreMap, places: Place[]) {
  const geojson: FeatureCollection<Point> = {
    type: "FeatureCollection",

    features: places.map(
      (place): Feature<Point> => ({
        type: "Feature",

        geometry: {
          type: "Point",
          coordinates: [place.lng, place.lat],
        },

        properties: {
          id: place.id,
          name: place.name,
          phone: place.phone,
        },
      }),
    ),
  };

  const existing = map.getSource(SOURCE.places) as GeoJSONSource | undefined;

  if (existing) {
    existing.setData(geojson);
    return;
  }

  map.addSource(SOURCE.places, {
    type: "geojson",
    data: geojson,
  });
}

/* =========================================
   LAYERS
========================================= */

export function addPlacesLayers(
  map: MapLibreMap,
  onPlaceClick?: (place: Place) => void,
) {
  // Gỡ event cũ, tránh đăng ký trùng.
  const previous = placeHandlers.get(map);

  if (previous) {
    for (const id of CLICKABLE_LAYERS) {
      map.off("click", id, previous.click);
      map.off("mouseenter", id, previous.enter);
      map.off("mouseleave", id, previous.leave);
    }
  }

  // Xóa layer cũ.
  [LAYER.phone, LAYER.name, LAYER.core, LAYER.point, LAYER.pulse].forEach(
    (id) => {
      if (map.getLayer(id)) {
        map.removeLayer(id);
      }
    },
  );

  /* =========================================
     1. VÒNG NGOÀI
  ========================================= */

  map.addLayer({
    id: LAYER.pulse,
    type: "circle",
    source: SOURCE.places,

    paint: {
      "circle-radius": [
        "interpolate",
        ["linear"],
        ["zoom"],
        6,
        6,
        10,
        9,
        14,
        13,
        18,
        16,
      ],

      "circle-color": "#dc2626",
      "circle-opacity": 0.12,

      "circle-stroke-width": 1,
      "circle-stroke-color": "#dc2626",
      "circle-stroke-opacity": 0.15,
    },
  });

  /* =========================================
     2. MARKER CHÍNH
  ========================================= */

  map.addLayer({
    id: LAYER.point,
    type: "circle",
    source: SOURCE.places,

    paint: {
      "circle-radius": [
        "interpolate",
        ["linear"],
        ["zoom"],
        6,
        3,
        10,
        5,
        14,
        6.5,
        18,
        8,
      ],

      "circle-color": "#ffffff",
      "circle-opacity": 1,

      "circle-stroke-width": 1.5,
      "circle-stroke-color": "#dc2626",
    },
  });

  /* =========================================
     3. CHẤM TRUNG TÂM
  ========================================= */

  map.addLayer({
    id: LAYER.core,
    type: "circle",
    source: SOURCE.places,

    paint: {
      "circle-radius": [
        "interpolate",
        ["linear"],
        ["zoom"],
        6,
        1.5,
        10,
        2.5,
        14,
        3.5,
        18,
        4.5,
      ],

      "circle-color": "#dc2626",
      "circle-opacity": 1,
    },
  });

  /* =========================================
     4. TÊN ĐỊA ĐIỂM
  ========================================= */

  map.addLayer({
    id: LAYER.name,
    type: "symbol",
    source: SOURCE.places,

    layout: {
      "text-field": ["get", "name"],

      "text-font": ["Open Sans Bold"],

      "text-size": [
        "interpolate",
        ["linear"],
        ["zoom"],
        6,
        8,
        10,
        10,
        14,
        11,
        18,
        13,
      ],

      "text-anchor": "bottom",
      "text-offset": [0, -1.3],

      "text-letter-spacing": 0.02,
      "text-max-width": 14,
      "text-padding": 4,

      "text-allow-overlap": false,
      "text-ignore-placement": false,
    },

    paint: {
      "text-color": "#1e293b",

      "text-halo-color": "#ffffff",
      "text-halo-width": 1.5,
      "text-halo-blur": 0.4,
    },
  });

  /* =========================================
     5. CLICK EVENT
  ========================================= */

  const handlePlaceClick = (event: MapLayerMouseEvent) => {
    const feature = event.features?.[0];

    if (!feature?.properties) return;
    if (feature.geometry.type !== "Point") return;

    const [lng, lat] = feature.geometry.coordinates;

    const place: Place = {
      id: feature.properties.id,
      name: feature.properties.name,
      phone: feature.properties.phone,
      lng,
      lat,
      locationName: feature.properties.locationName,
      commander: feature.properties.commander,
    };

    onPlaceClick?.(place);
  };

  /* =========================================
     6. HOVER EVENT
  ========================================= */

  const handleMouseEnter = () => {
    map.getCanvas().style.cursor = "pointer";
  };

  const handleMouseLeave = () => {
    map.getCanvas().style.cursor = "";
  };

  placeHandlers.set(map, {
    click: handlePlaceClick,
    enter: handleMouseEnter,
    leave: handleMouseLeave,
  });

  for (const id of CLICKABLE_LAYERS) {
    map.on("click", id, handlePlaceClick);

    map.on("mouseenter", id, handleMouseEnter);

    map.on("mouseleave", id, handleMouseLeave);
  }
}
