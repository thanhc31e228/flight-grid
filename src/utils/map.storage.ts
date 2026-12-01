import { MAP_CONFIG } from "../config/map.config";

export const BASE_COORDINATES_KEY = "base_coordinates";

export type Coordinates = [lng: number, lat: number];

export function getBaseCoordinates(): Coordinates {
  try {
    const saved = localStorage.getItem(BASE_COORDINATES_KEY);

    if (saved) {
      const coordinates: unknown = JSON.parse(saved);

      if (
        Array.isArray(coordinates) &&
        coordinates.length === 2 &&
        coordinates.every(
          (value) => typeof value === "number" && Number.isFinite(value),
        ) &&
        Math.abs(coordinates[0]) <= 180 &&
        Math.abs(coordinates[1]) <= 90
      ) {
        return coordinates as Coordinates;
      }
    }
  } catch (error) {
    console.error("Không thể đọc baseCoordinates:", error);
  }

  return [...MAP_CONFIG.COORDINATES_OFFICE.c31];
}

export function setBaseCoordinates(coordinates: Coordinates): void {
  try {
    localStorage.setItem(BASE_COORDINATES_KEY, JSON.stringify(coordinates));
  } catch (error) {
    console.error("Không thể lưu baseCoordinates:", error);
  }
}
