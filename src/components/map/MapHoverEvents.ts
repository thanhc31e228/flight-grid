import {
  Popup,
  type Map as MapLibreMap,
  type MapMouseEvent,
} from "maplibre-gl";

import { formatGridId } from "../../utils/formatGridId";

import {
  bearingToMil,
  formatMil,
  getBearing,
  getDistanceMeters,
} from "../MapTiler/utils/measurement";

import { getBaseCoordinates } from "../../utils/map.storage";
import { speechService } from "../../services/speech.service";

type WaypointPopupData = {
  idAircraft?: string;
  isLast: boolean;
  gridId: string;
  speed?: number;
  mil: string;
  distanceMeters: number;
};

// Tạo giao diện popup
function createWaypointPopupContent({
  idAircraft,
  isLast,
  gridId,
  speed,
  mil,
  distanceMeters,
}: WaypointPopupData): HTMLDivElement {
  const container = document.createElement("div");

  container.className = "text-xs text-gray-800 leading-4 whitespace-nowrap";

  const addRow = (label: string, value: string) => {
    const row = document.createElement("div");

    row.className = "flex items-center justify-between gap-3";

    const labelElement = document.createElement("span");
    labelElement.textContent = `${label}:`;

    const valueElement = document.createElement("span");
    valueElement.className = "font-semibold tabular-nums";
    valueElement.textContent = value;

    row.append(labelElement, valueElement);
    container.appendChild(row);
  };

  addRow("Tốp", idAircraft ?? "");
  addRow("Ô tọa độ", gridId);

  // Chỉ hiển thị tốc độ ở point cuối
  if (isLast) {
    addRow(
      "Tốc độ",
      typeof speed === "number" ? `${speed.toFixed(2)} m/s` : "--",
    );
  }

  addRow("Phương vị", mil);
  addRow("Cự ly", `${distanceMeters} m`);

  return container;
}

export function registerWaypointHoverEvents(map: MapLibreMap) {
  let popup: Popup | null = null;
  let currentName = "";

  const hoverAudio = createHoverAudio(
    (files) => speechService.play(files, 0.05, 1.4),
    () => speechService.stop(),
    500,
  );

  const HOVER_LAYERS = [
    "aircraft-playback-layer",
    "playback-points-layer",
    "points-layer",
  ];

  const resetHover = () => {
    popup?.remove();

    currentName = "";

    hoverAudio.reset();

    map.getCanvas().style.cursor = "crosshair";
  };

  const handleMouseMove = (e: MapMouseEvent) => {
    // Chỉ query các layer đang tồn tại
    const availableLayers = HOVER_LAYERS.filter((id) => !!map.getLayer(id));

    if (availableLayers.length === 0) {
      resetHover();
      return;
    }

    const features = map.queryRenderedFeatures(e.point, {
      layers: availableLayers,
    });

    // Ưu tiên máy bay đang bay, sau đó đến waypoint
    const feature =
      features.find((f) => f.layer.id === "aircraft-playback-layer") ??
      features.find((f) => f.layer.id === "playback-points-layer") ??
      features.find((f) => f.layer.id === "points-layer");

    if (!feature || feature.geometry.type !== "Point") {
      resetHover();
      return;
    }

    const coordinates = feature.geometry.coordinates as [number, number];

    const properties = feature.properties;

    const isPlaybackAircraft = feature.layer.id === "aircraft-playback-layer";

    const isLast =
      isPlaybackAircraft ||
      properties?.isLast === true ||
      properties?.isLast === "true";

    const idAircraft = String(properties?.aircraftId ?? properties?.id ?? "");

    const gridId = formatGridId(properties?.coordinateGridId) ?? "--";

    const rawSpeed = properties?.speed;

    const speed =
      rawSpeed != null && rawSpeed !== "" && Number.isFinite(Number(rawSpeed))
        ? Number(rawSpeed)
        : undefined;

    const baseCoordinates = getBaseCoordinates();

    // Phương vị
    const bearing = getBearing(baseCoordinates, coordinates);

    const mil = formatMil(bearingToMil(bearing));

    // Cự ly
    const distanceMeters = Math.round(
      getDistanceMeters(baseCoordinates, coordinates),
    );

    const data: WaypointPopupData = {
      idAircraft,
      isLast,
      gridId,
      speed,
      mil,
      distanceMeters,
    };

    // Audio giữ nguyên trạng thái tắt như code hiện tại.
    // Có thể bật lại khi cần.

    const name = JSON.stringify(data);

    map.getCanvas().style.cursor = "pointer";

    if (!popup) {
      popup = new Popup({
        closeButton: false,
        closeOnClick: false,
        offset: 10,
        maxWidth: "none",
        className: "waypoint-popup",
      });
    }

    if (currentName !== name) {
      popup.setDOMContent(createWaypointPopupContent(data));

      currentName = name;
    }

    popup.setLngLat(coordinates);

    if (!popup.isOpen()) {
      popup.addTo(map);
    }
  };

  const handleMouseOut = () => {
    resetHover();
  };

  map.on("mousemove", handleMouseMove);
  map.on("mouseout", handleMouseOut);

  return () => {
    map.off("mousemove", handleMouseMove);
    map.off("mouseout", handleMouseOut);

    hoverAudio.dispose();

    popup?.remove();
    popup = null;

    currentName = "";

    map.getCanvas().style.cursor = "crosshair";
  };
}
export function createHoverAudio(
  onPlay: (files: string[]) => void | Promise<void>,
  onStop: () => void,
  delay = 500,
) {
  let currentKey: string | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let disposed = false;

  const reset = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }

    if (currentKey !== null) {
      currentKey = null;
      onStop();
    }
  };

  const hover = (key: string, files: string[]) => {
    if (disposed || currentKey === key) return;

    reset();

    currentKey = key;

    timer = setTimeout(() => {
      timer = null;

      if (disposed || currentKey !== key) return;

      Promise.resolve()
        .then(() => onPlay(files))
        .catch((error) => {
          console.error("[HOVER AUDIO ERROR]", error);
        });
    }, delay);
  };

  const dispose = () => {
    disposed = true;
    reset();
  };

  return {
    hover,
    reset,
    dispose,
  };
}
function getNumberAudioFiles(value: number): string[] {
  if (!Number.isFinite(value) || value < 0) {
    return [];
  }

  const number = Math.round(value);

  if (number === 0) return ["0"];

  const files: string[] = [];

  const readThreeDigits = (num: number, full: boolean = false): string[] => {
    const result: string[] = [];

    const hundreds = Math.floor(num / 100);
    const tens = Math.floor((num % 100) / 10);
    const units = num % 10;

    // Hàng trăm
    if (hundreds > 0 || full) {
      result.push(String(hundreds), "tram");
    }

    // Hàng chục
    if (tens > 1) {
      result.push(String(tens));

      if (units === 0) {
        result.push("muoi-hang-chuc");
      }
    } else if (tens === 1) {
      result.push("muoi");
    } else if (units > 0 && (hundreds > 0 || full)) {
      result.push("linh");
    }

    // Hàng đơn vị
    if (units === 1 && tens > 1) {
      result.push("mot");
    } else if (units === 5 && tens > 0) {
      result.push("lam");
    } else if (units > 0) {
      result.push(String(units));
    }

    return result;
  };

  // Hàng nghìn
  const thousands = Math.floor(number / 1000);
  const remainder = number % 1000;

  if (thousands > 0) {
    files.push(...getNumberAudioFiles(thousands), "nghin");
  }

  // Hàng trăm, chục, đơn vị
  if (remainder > 0) {
    files.push(...readThreeDigits(remainder, thousands > 0));
  }

  return files;
}
function getWaypointAudioFiles(
  aircraftId: string,
  mil: string,
  distanceMeters: number,
): string[] {
  const aircraftDigits = String(aircraftId).replace(/\D/g, "").split("");

  const bearingDigits = mil.replace(/\D/g, "").split("");

  return [
    // Đọc số tốp
    "top",
    ...aircraftDigits,

    // Đọc phương vị
    "phuong-vi",
    ...bearingDigits,

    // Đọc cự ly
    "cu-ly",
    ...getNumberAudioFiles(distanceMeters),
  ];
}
