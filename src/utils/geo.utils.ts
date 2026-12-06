import { Geodesic } from "geographiclib-geodesic";

import { MAP_CONFIG } from "../config/map.config";

export type GeoCenter = [number, number];

const geod = Geodesic.WGS84;

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

// Giữ lại để tương thích với code cũ nếu còn sử dụng
export function getMetersPerDegree(center: GeoCenter = MAP_CONFIG.CENTER_GRID) {
  return {
    lat: 111320,
    lng: 111320 * Math.cos(center[1] * DEG_TO_RAD),
  };
}

// ========================================
// METERS -> LNG LAT
// ========================================

export function metersToLngLat(
  x: number,
  y: number,
  center: GeoCenter = MAP_CONFIG.CENTER_GRID,
): [number, number] {
  const [centerLng, centerLat] = center;

  const distance = Math.hypot(x, y);

  if (distance === 0) {
    return [centerLng, centerLat];
  }

  // Hướng tính từ phía Bắc, theo chiều kim đồng hồ
  const bearing = Math.atan2(x, y) * RAD_TO_DEG;

  const result = geod.Direct(centerLat, centerLng, bearing, distance);

  if (result.lon2 == null || result.lat2 == null) {
    throw new Error("Không thể chuyển đổi tọa độ");
  }

  return [result.lon2, result.lat2];
}

// ========================================
// LNG LAT -> METERS
// ========================================

export function lngLatToMeters(
  lng: number,
  lat: number,
  center: GeoCenter = MAP_CONFIG.CENTER_GRID,
): { x: number; y: number } {
  const [centerLng, centerLat] = center;

  const result = geod.Inverse(centerLat, centerLng, lat, lng);

  if (result.s12 == null || result.azi1 == null) {
    throw new Error("Không thể chuyển đổi tọa độ");
  }

  const bearing = result.azi1 * DEG_TO_RAD;

  return {
    x: result.s12 * Math.sin(bearing),
    y: result.s12 * Math.cos(bearing),
  };
}

// ========================================
// TÍNH KHOẢNG CÁCH THỰC TẾ (MÉT)
// ========================================

export function getGeodesicDistance(
  from: [number, number],
  to: [number, number],
): number {
  const result = geod.Inverse(from[1], from[0], to[1], to[0]);

  if (result.s12 == null) {
    throw new Error("Không thể tính khoảng cách");
  }

  return result.s12;
}
