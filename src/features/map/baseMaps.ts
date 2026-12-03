const MAP_SERVER_URL = (
  process.env.REACT_APP_BASE_URL_MAP_SERVER || "http://localhost:8081"
).replace(/\/+$/, "");

const MAP_STYLE_STORAGE_KEY = "map_style_id";

export type MapStyleId = "basic";

export const DEFAULT_MAP_STYLE_ID: MapStyleId = "basic";

export const MAP_STYLE_LABELS: Record<MapStyleId, string> = {
  basic: "Bản đồ đường phố",
};

const MAP_STYLE_PATHS: Record<MapStyleId, string> = {
  basic: "/styles/basic-preview/style.json",
};

export function getMapStyleUrl(id: MapStyleId): string {
  const path = MAP_STYLE_PATHS[id] ?? MAP_STYLE_PATHS[DEFAULT_MAP_STYLE_ID];

  return `${MAP_SERVER_URL}${path}`;
}

export function loadMapStyleId(): MapStyleId {
  try {
    const saved = localStorage.getItem(MAP_STYLE_STORAGE_KEY);

    if (saved && Object.prototype.hasOwnProperty.call(MAP_STYLE_PATHS, saved)) {
      return saved as MapStyleId;
    }
  } catch (error) {
    console.error("Không thể đọc map style:", error);
  }

  return DEFAULT_MAP_STYLE_ID;
}

export function saveMapStyleId(id: MapStyleId): void {
  try {
    localStorage.setItem(MAP_STYLE_STORAGE_KEY, id);
  } catch (error) {
    console.error("Không thể lưu map style:", error);
  }
}
