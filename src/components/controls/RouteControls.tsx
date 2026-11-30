import { useState } from "react";
import { aircraftService } from "../../services/aircraft/aircraft.service";
import { Undo2, Trash2 } from "lucide-react";
import { useAirCraftContext } from "../../context/MakerContext";
import { useUser } from "../../context/UserContext";

const buttonClass = `flex h-8 min-w-0 items-center justify-center gap-1.5 rounded border border-gray-300 bg-white px-2 text-xs font-medium text-gray-700 hover:bg-gray-100 focus:outline-none focus-visible:ring-1 focus-visible:ring-gray-500 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-white`;

export default function RouteControls() {
  const [error, setError] = useState("");
  const { user } = useUser();
  const { aircrafts, selectedAircraftId, undoPoint, clearPoints } =
    useAirCraftContext();
  const selectedAircraft = aircrafts.find(
    (item) => item.id === selectedAircraftId,
  );
  const count = selectedAircraft?.points.length ?? 0;
  const isOwner =
    !!user && !!selectedAircraft && selectedAircraft.createdBy === user.userId;
  const disabled = !selectedAircraft || count === 0 || !isOwner;
  const handleUndo = () => {
    if (disabled || !selectedAircraft || !user) return;
    setError("");
    if (!aircraftService.isConnected()) {
      setError("WebSocket chưa kết nối!");
      return;
    }
    undoPoint(selectedAircraft.id);
  };
  const handleClear = () => {
    if (disabled || !selectedAircraft || !user) return;
    setError("");
    if (!aircraftService.isConnected()) {
      setError("WebSocket chưa kết nối!");
      return;
    }
    if (
      !window.confirm(
        `Xóa toàn bộ ${count} tọa độ của Tốp ${selectedAircraft.id}?`,
      )
    )
      return;
    if (!aircraftService.isConnected()) {
      setError("WebSocket chưa kết nối!");
      return;
    }
    clearPoints(selectedAircraft.id);
  };
  return (
    <div>
      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={handleUndo}
          disabled={disabled}
          title={
            selectedAircraft && !isOwner
              ? "Bạn không có quyền chỉnh sửa Tốp này"
              : "Hoàn tác tọa độ cuối cùng"
          }
          className={buttonClass}
        >
          <Undo2 size={14} className="shrink-0" /> Hoàn tác
        </button>
        <button
          type="button"
          onClick={handleClear}
          disabled={disabled}
          title={
            selectedAircraft && !isOwner
              ? "Bạn không có quyền chỉnh sửa Tốp này"
              : "Xóa tất cả tọa độ"
          }
          className={`${buttonClass} enabled:hover:border-red-200 enabled:hover:bg-red-50 enabled:hover:text-red-600`}
        >
          <Trash2 size={14} className="shrink-0" /> Xóa tất cả
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-1 text-xs text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
