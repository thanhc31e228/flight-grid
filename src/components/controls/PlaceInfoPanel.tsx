import { usePlaceContext } from "../../context/PlaceContext";
import type { Place } from "../../features/places/place.types";
import { X } from "lucide-react";

type Props = {
  place: Place | null;
};

function formatCoordinate(value?: number) {
  if (value == null || !Number.isFinite(value)) return null;

  return value.toFixed(6);
}

function Row({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="flex items-start justify-between gap-2 text-[11px] leading-4">
      <span className="shrink-0 text-gray-500">{label}</span>

      <span className="min-w-0 whitespace-normal break-words text-right font-medium text-gray-800">
        {value || "—"}
      </span>
    </div>
  );
}

export default function PlaceInfoPanel({ place }: Props) {
  const { setPlaceSelected } = usePlaceContext();

  if (!place) return null;

  return (
    <div className="pointer-events-auto w-52 select-none rounded border border-gray-300 bg-white shadow-sm">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-gray-200 px-2 py-1">
        <h3 className="min-w-0 break-words text-xs font-semibold text-gray-900">
          {place.name || place.id}
        </h3>

        <button
          type="button"
          title="Đóng"
          aria-label="Đóng"
          onClick={() => setPlaceSelected(null)}
          className="shrink-0 rounded p-0.5 text-gray-500 hover:bg-gray-100 hover:text-gray-900"
        >
          <X size={13} />
        </button>
      </div>

      {/* Information */}
      <div className="space-y-0.5 px-2 py-1.5">
        <Row label="Địa điểm" value={place.locationName} />

        <Row label="Chỉ huy" value={place.commander} />

        <Row label="SĐT" value={place.phone} />

        <Row label="Vĩ độ" value={formatCoordinate(place.lat)} />

        <Row label="Kinh độ" value={formatCoordinate(place.lng)} />
      </div>
    </div>
  );
}
