import { useEffect, useRef, useState } from "react";
import { Layers, ChevronDown } from "lucide-react";

import { usePlaceContext } from "../../context/PlaceContext";
import { useMapContext } from "../../context/MapContext";

import {
  loadMapStyleId,
  MAP_STYLE_LABELS,
  type MapStyleId,
} from "../../features/map/baseMaps";

export interface LayerVisibility {
  labels: boolean;
  places: boolean;
  bearingRings: boolean;
}

interface LayerToggleMenuProps {
  value: LayerVisibility;
  onChange: (next: LayerVisibility) => void;
  label?: string;
  className?: string;
}

const ITEMS: {
  key: keyof LayerVisibility;
  text: string;
}[] = [
  { key: "labels", text: "Nhãn" },
  { key: "places", text: "Địa điểm" },
  { key: "bearingRings", text: "Vòng phương vị" },
];

const STYLE_ITEMS = Object.entries(MAP_STYLE_LABELS) as [MapStyleId, string][];

const itemClass = `
  flex cursor-pointer select-none items-center
  gap-2 px-3 py-2 text-xs text-gray-700
  hover:bg-gray-50
`;

export default function LayerToggleMenu({
  value,
  onChange,
  label = "Lớp",
  className = "",
}: LayerToggleMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const { showPlace, togglePlace } = usePlaceContext();

  const {
    showAzimuth,
    toggleAzimuth,
    showPlace: showPlaceLabel,
    togglePlace: togglePlaceLabel,
    mapStyleId,
    setMapStyleId,
  } = useMapContext();

  useEffect(() => {
    const saved = loadMapStyleId();

    if (saved !== mapStyleId) {
      setMapStyleId(saved);
    }

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Đóng khi click bên ngoài hoặc nhấn Escape
  useEffect(() => {
    if (!open) return;

    const handleClick = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClick);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("mousedown", handleClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const checked: Record<keyof LayerVisibility, boolean> = {
    labels: showPlaceLabel,
    places: showPlace,
    bearingRings: showAzimuth,
  };

  const toggle = (key: keyof LayerVisibility) => {
    if (key === "places") return togglePlace();

    if (key === "bearingRings") return toggleAzimuth();

    if (key === "labels") return togglePlaceLabel();

    onChange({
      ...value,
      [key]: !value[key],
    });
  };

  return (
    <div
      ref={rootRef}
      className={`pointer-events-auto relative shrink-0 ${className}`}
    >
      {/* Nút mở menu */}
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="
          flex h-8 items-center gap-2
          rounded-md border border-gray-300
          bg-white px-3 text-xs font-medium
          text-gray-700 hover:bg-gray-50
        "
      >
        <Layers size={14} />

        {label}

        <ChevronDown
          size={13}
          className={`
            text-gray-500 transition-transform
            ${open ? "rotate-180" : ""}
          `}
        />
      </button>

      {/* Menu mở xuống dưới */}
      {open && (
        <div
          className="
            custom-scrollbar
            absolute left-0 top-full z-40 mt-1
            w-[220px] max-h-[calc(100dvh-100px)]
            overflow-y-auto rounded-md
            border border-gray-300 bg-white py-1
          "
        >
          {/* Các lớp hiển thị */}
          <div className="px-3 pb-1 pt-2 text-xs font-semibold text-gray-800">
            Hiển thị
          </div>

          {ITEMS.map(({ key, text }) => (
            <label key={key} className={itemClass}>
              <input
                type="checkbox"
                checked={checked[key]}
                onChange={() => toggle(key)}
                className="h-3.5 w-3.5 accent-gray-700"
              />

              <span>{text}</span>
            </label>
          ))}

          <div className="my-1 border-t border-gray-200" />

          {/* Nền bản đồ */}
          <div className="px-3 pb-1 pt-2 text-xs font-semibold text-gray-800">
            Nền bản đồ
          </div>

          {STYLE_ITEMS.map(([id, text]) => (
            <label key={id} className={itemClass}>
              <input
                type="radio"
                name="map-base-style"
                checked={mapStyleId === id}
                onChange={() => setMapStyleId(id)}
                className="h-3.5 w-3.5 accent-gray-700"
              />

              <span>{text}</span>
            </label>
          ))}
        </div>
      )}
    </div>
  );
}
