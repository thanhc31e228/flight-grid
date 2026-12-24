import { Settings } from "lucide-react";
import { useCursorCoords } from "../MapTiler/utils/cursor.store";
import { formatGridId } from "../../utils/formatGridId";
import { formatDistanceMetersToKm } from "../MapTiler/utils/measurement";
import AlarmButton from "../AlarmButton";
import AlarmNotification from "./AlarmNotification";

type Props = {
  onOpenSettings: () => void;
};

const itemClass = `
  flex shrink-0 items-center gap-1.5 px-3
`;

const labelClass = `
  text-xs font-medium text-gray-500
`;

const valueClass = `
  font-mono text-xs font-medium tabular-nums text-gray-800
`;

export default function MeasurementBar({ onOpenSettings }: Props) {
  const coords = useCursorCoords();

  return (
    <div className="relative flex h-9 w-full items-center bg-white">
      <AlarmNotification />
      {/* Thông số đo đạc */}
      <div className="min-w-0 flex-1 overflow-x-auto">
        <div className="flex w-max min-w-full items-center justify-center divide-x divide-gray-200 whitespace-nowrap">
          {/* Kinh độ */}
          <div className={itemClass}>
            <span className={labelClass}>Kinh độ:</span>

            <span className={valueClass}>
              {coords ? `${coords.lng.toFixed(6)}°` : "--"}
            </span>
          </div>

          {/* Vĩ độ */}
          <div className={itemClass}>
            <span className={labelClass}>Vĩ độ:</span>

            <span className={valueClass}>
              {coords ? `${coords.lat.toFixed(6)}°` : "--"}
            </span>
          </div>

          {/* Tọa độ 5x5 */}
          <div className={itemClass}>
            <span className={labelClass}>Tọa độ 5x5:</span>

            <span className={valueClass}>
              {coords ? formatGridId(coords.gridId) : "--"}
            </span>
          </div>

          {/* Phương vị */}
          <div className={itemClass}>
            <span className={labelClass}>Phương vị:</span>

            <span className={valueClass}>{coords ? coords.mil : "--"}</span>
          </div>

          {/* Cự ly */}
          <div className={itemClass}>
            <span className={labelClass}>Cự ly:</span>

            <span className={valueClass}>
              {coords
                ? `${coords.distance}m | ${formatDistanceMetersToKm(coords.distance)}km`
                : "--"}
            </span>
          </div>
        </div>
      </div>
      {/* Báo động */}
      <AlarmButton />

      {/* Cài đặt */}
      <div className="ml-2 shrink-0 border-l border-gray-200 pl-2">
        <button
          type="button"
          onClick={onOpenSettings}
          title="Cài đặt"
          aria-label="Mở cài đặt"
          className="
            flex h-7 w-7 items-center justify-center
            rounded text-gray-600
            hover:bg-gray-100 hover:text-gray-900
            focus:outline-none focus-visible:ring-1
            focus-visible:ring-gray-500
          "
        >
          <Settings size={16} />
        </button>
      </div>
    </div>
  );
}
