import { usePlaceContext } from "../../context/PlaceContext";
import type { Place } from "../../features/places/place.types";

type Props = {
  place: Place | null;
};

function formatCoordinate(value?: number) {
  if (value == null || !Number.isFinite(value)) return null;
  return value.toFixed(6);
}

function Row({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="flex items-center justify-between gap-3 text-xs">
      <span className="shrink-0 text-gray-500">{label}</span>

      <span className="min-w-0 break-words text-right font-medium tabular-nums text-gray-900">
        {value || "—"}
      </span>
    </div>
  );
}

export default function PlaceInfoPanel({ place }: Props) {
  const { setPlaceSelected } = usePlaceContext();

  if (!place) return null;

  return (
    <div className="pointer-events-auto w-56 select-none rounded-md border border-gray-300 bg-white shadow-sm">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-gray-200 px-3 py-2">
        <h3 className="min-w-0 truncate text-sm font-semibold text-gray-900">
          {place.name || place.id}
        </h3>

        <button
          type="button"
          title="Đóng"
          aria-label="Đóng"
          onClick={() => setPlaceSelected(null)}
          className="shrink-0 rounded p-1 text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-900"
        >
          <svg
            viewBox="0 0 20 20"
            className="h-3.5 w-3.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          >
            <path d="M5 5l10 10M15 5L5 15" />
          </svg>
        </button>
      </div>

      {/* Information */}
      <div className="space-y-2 px-3 py-3">
        <Row label="Điện thoại" value={place.phone} />
        <Row label="Vĩ độ" value={formatCoordinate(place.lat)} />
        <Row label="Kinh độ" value={formatCoordinate(place.lng)} />
      </div>
    </div>
  );
}
