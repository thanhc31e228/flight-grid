import { ReactNode, useState } from "react";
import { ChevronDown } from "lucide-react";

import type { AirCraft } from "../MapTiler/types/map.types";
import AnimatedSpeed from "../AnimatedSpeed";

// Định dạng thời gian xuất hiện
function formatAppearanceTime(value?: string) {
  if (!value) return null;

  const digits = value.replace(/\D/g, "").padStart(4, "0");

  return `${digits.slice(0, 2)}h${digits.slice(2, 4)}`;
}

// Định dạng độ cao
function formatAltitude(value?: string) {
  if (!value) return null;

  const hm = Number(value);

  if (Number.isNaN(hm)) return value;

  return `${value}`;
}

// Định dạng tốc độ
function formatSpeed(value?: number) {
  if (value === undefined || value === null) return null;

  return `${(value * 3.6).toFixed(0)} km/h`;
}

type Props = {
  aircraft: AirCraft | null;
};

// Một dòng thông tin
function Row({ label, value }: { label: string; value?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 py-1">
      <span className="shrink-0 text-xs text-gray-500">{label}</span>

      <span className="min-w-0 break-words text-right text-xs font-medium tabular-nums text-gray-900">
        {value ?? "—"}
      </span>
    </div>
  );
}

export default function AircraftInfoPanel({ aircraft }: Props) {
  const [isOpen, setIsOpen] = useState(true);

  if (!aircraft) return null;

  return (
    <section
      className="
        pointer-events-auto w-[250px] max-w-full
        shrink-0 overflow-hidden rounded-md
        border border-gray-300 bg-white
      "
    >
      {/* Tiêu đề */}
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((prev) => !prev)}
        className="
          flex h-9 w-full items-center gap-2
          px-3 text-left hover:bg-gray-50
        "
      >
        <span
          className="h-2.5 w-2.5 shrink-0 rounded-full"
          style={{
            backgroundColor: aircraft.color || "#9ca3af",
          }}
        />

        <span className="min-w-0 flex-1 truncate text-sm font-semibold text-gray-900">
          Tốp {aircraft.name || aircraft.id}
        </span>

        <ChevronDown
          size={15}
          className={`
            shrink-0 text-gray-500
            transition-transform duration-150
            ${isOpen ? "rotate-180" : ""}
          `}
        />
      </button>

      {/* Nội dung */}
      {isOpen && (
        <div className="border-t border-gray-200 px-3 py-2">
          <Row label="Số tốp" value={aircraft.id} />

          <Row label="SL - KL" value={aircraft.aircraftCode} />

          <Row label="Độ cao (hm)" value={formatAltitude(aircraft.altitude)} />

          <Row
            label="Xuất hiện"
            value={formatAppearanceTime(aircraft.appearanceTime)}
          />

          <Row
            label="Tốc độ"
            value={<AnimatedSpeed key={aircraft.id} speed={aircraft.speed} />}
          />

          <Row label="Số tọa độ" value={String(aircraft.points.length)} />

          <Row label="Người tạo" value={aircraft.createdByUsername} />
        </div>
      )}
    </section>
  );
}
