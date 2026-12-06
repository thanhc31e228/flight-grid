import { COLS, ROWS } from "../components/MapTiler/map.constants";

export const MAP_CONFIG = {
  CENTER_GRID: [106.263569, 21.394697] as [number, number], // tọa độ lưới ô vuông
  // CENTER_GRID: [105.858352, 21.043252] as [number, number],
  COORDINATES_OFFICE: {
    c31: [106.272851, 21.395142] as [number, number],
    c32: [106.248248, 21.38627] as [number, number],
    c5: [106.237007, 21.395117] as [number, number],
    c4: [106.271729, 21.403599] as [number, number],
  },
  INITIAL_ZOOM: 9,

  MAP_STYLES: {
    streets: "https://api.maptiler.com/maps/streets-v4/style.json",
    satellite: "https://api.maptiler.com/maps/satellite/style.json",
    hybrid: `https://api.maptiler.com/maps/hybrid/style.json`,
  },
  ALTITUDE_UNIT_M: 100,
  ROUTE: {
    COLOR: "#ff2222",
    WIDTH: 2,
  },
  DEFAULT_MAP_STYLE: "streets",
  STORAGE_KEY: "map-base-style",
  RANGE_M_37: 3500, // phạm vi hiệu quả của 37
  RANGE_M_57: 6000, // phạm vi hiệu quả của 57
};

// cấu hình lưới bản đồ
export const MAP_GRID_CONFIG = {
  COLS: COLS,
  ROWS: ROWS,
  // mỗi ô lưới cấp 1 có kích thước 20km x 20km
  CELL_SIZE: 20000, // 20km

  LEVEL_2_ROWS: 5,
  LEVEL_2_COLS: 5,

  ROUTE_RADIUS: 0.25,
  ROUTE_STEPS: 12,
};
