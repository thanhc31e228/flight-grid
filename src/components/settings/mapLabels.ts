import type { Map } from "maplibre-gl";

export function configureMapLabels(map: Map): void {
  const layers = map.getStyle()?.layers ?? [];

  layers.forEach((layer) => {
    if (layer.type !== "symbol") return;

    const textField = map.getLayoutProperty(layer.id, "text-field");

    if (!textField) return;

    // Chỉ xử lý các layer tên địa danh
    if (!JSON.stringify(textField).includes("name")) return;

    // Hiển thị từ zoom 0
    map.setLayerZoomRange(layer.id, 0, 24);

    // Cho phép các nhãn chồng lên nhau
    map.setLayoutProperty(layer.id, "text-allow-overlap", true);

    // Không cản trở việc hiển thị các nhãn khác
    map.setLayoutProperty(layer.id, "text-ignore-placement", true);

    // Kích thước chữ theo mức zoom
    map.setLayoutProperty(layer.id, "text-size", [
      "interpolate",
      ["linear"],
      ["zoom"],
      0,
      9,
      5,
      10,
      8,
      11,
      12,
      13,
      18,
      15,
    ]);
  });
}
