import circle from "@turf/circle";
import type { GeoJSONSource, Map as MapLibreMap } from "maplibre-gl";
import type { FeatureCollection, Polygon } from "geojson";
import { getFireZoneRadius } from "./layer.utils";

const ZONE_SOURCE = "base-zone";

// Dữ liệu rỗng dùng để ẩn vùng
const EMPTY_ZONE: FeatureCollection<Polygon> = {
  type: "FeatureCollection",
  features: [],
};

// vùng theo độ cao máy bay
export function setZoneLayer(
  map: MapLibreMap,
  coordinates: [lng: number, lat: number],
  range: number, // cự ly  (m)
  altitude: number, // độ cao máy bay (m), nhớ đổi hm -> m (hm * 100)
) {
  const radiusM = getFireZoneRadius(range, altitude);

  // Bán kính = 0 thì không vẽ vùng
  const data =
    radiusM > 0
      ? circle(coordinates, radiusM / 1000, {
          steps: 128,
          units: "kilometers",
        })
      : EMPTY_ZONE;

  const source = map.getSource(ZONE_SOURCE) as GeoJSONSource | undefined;

  // Đã có source thì chỉ cập nhật dữ liệu
  if (source) {
    source.setData(data);
    return;
  }

  map.addSource(ZONE_SOURCE, {
    type: "geojson",
    data,
  });

  map.addLayer({
    id: "base-zone-fill",
    type: "fill",
    source: ZONE_SOURCE,
    paint: {
      "fill-color": "#ef4444",
      "fill-opacity": 0.22,
    },
  });

  map.addLayer({
    id: "base-zone-outline",
    type: "line",
    source: ZONE_SOURCE,
    paint: {
      "line-color": "#dc2626",
      "line-width": 2,
      "line-opacity": 0.9,
      "line-dasharray": [2, 1],
    },
  });
}
