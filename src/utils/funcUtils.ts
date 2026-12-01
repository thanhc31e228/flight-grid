import { MAP_CONFIG } from "../config/map.config";

export const isCoordinates57 = (baseCoordinates: [number, number]) => {
  return (
    (baseCoordinates[0] === MAP_CONFIG.COORDINATES_OFFICE.c4[0] &&
      baseCoordinates[1] === MAP_CONFIG.COORDINATES_OFFICE.c4[1]) ||
    (baseCoordinates[0] === MAP_CONFIG.COORDINATES_OFFICE.c5[0] &&
      baseCoordinates[1] === MAP_CONFIG.COORDINATES_OFFICE.c5[1])
  );
};
