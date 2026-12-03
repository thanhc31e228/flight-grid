// Tọa độ của một điểm trên bản đồ
export type Point = {
  lng: number;
  lat: number;
  appearanceTime?: string; // Thời gian xuất hiện (HHmm) ví dụ 1030 là 10h30
  coordinateGridId?: string; // id của tọa độ click, ví dụ 61 215
  azimuth?: string;
};

// Thông tin của một ô lưới
export type GridCell = {
  row: number;
  col: number;
};
export type AirCraft = {
  id: string; //401
  name?: string; //401
  color?: string; // #23e3
  points: Point[];
  aircraftCode?: string; // số lượng - kiểu loại (SK-KL): 0122
  altitude?: string; // Độ cao (hm) // vd 005
  appearanceTime?: string; // Thời gian xuất hiện (giờ, ví dụ 1106 là 11h06)
  speed?: number; // tốc độ, m/s
  createdBy: number;
  createdByUsername?: string;
};
