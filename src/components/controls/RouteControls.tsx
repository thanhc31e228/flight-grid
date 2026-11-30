import { useAirCraftContext } from "../../context/MakerContext";
import { useUser } from "../../context/UserContext";
import { aircraftService } from "../../services/aircraft.service";

export default function RouteControls() {
  const { user } = useUser();

  const { aircrafts, selectedAircraftId, undoPoint, clearPoints } =
    useAirCraftContext();

  // Tốp đang được chọn
  const selectedAircraft = aircrafts.find(
    (item) => item.id === selectedAircraftId,
  );

  // Số waypoint
  const count = selectedAircraft?.points.length ?? 0;

  // Kiểm tra quyền sở hữu
  const isOwner =
    !!user && !!selectedAircraft && selectedAircraft.createdBy === user.userId;

  const disabled = !selectedAircraft || count === 0 || !isOwner;

  // ======================================
  // HOÀN TÁC
  // ======================================

  const handleUndo = () => {
    if (disabled || !selectedAircraft || !user) return;

    // Cập nhật local
    undoPoint(selectedAircraft.id);
  };

  // ======================================
  // XÓA TẤT CẢ
  // ======================================

  const handleClear = () => {
    if (disabled || !selectedAircraft || !user) return;

    // Cập nhật local
    clearPoints(selectedAircraft.id);
  };

  return (
    <div className="grid grid-cols-2 gap-2">
      <button
        type="button"
        onClick={handleUndo}
        disabled={disabled}
        title={
          selectedAircraft && !isOwner
            ? "Bạn không có quyền chỉnh sửa Tốp này"
            : "Hoàn tác tọa độ cuối cùng"
        }
        className="
          flex h-9 items-center justify-center gap-2 rounded-md
          border border-gray-300 bg-white px-3
          text-sm font-medium text-gray-700 transition-colors
          hover:bg-gray-50
          focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-900
          disabled:cursor-not-allowed disabled:opacity-40
        "
      >
        <span aria-hidden="true" className="leading-none">
          ↶
        </span>
        Hoàn tác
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
        className="
          flex h-9 items-center justify-center gap-2 rounded-md
          border border-gray-300 bg-white px-3
          text-sm font-medium text-gray-700 transition-colors
          hover:bg-gray-50
          focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-900
          disabled:cursor-not-allowed disabled:opacity-40
        "
      >
        <span aria-hidden="true" className="leading-none">
          ⌫
        </span>
        Xóa tất cả
      </button>
    </div>
  );
}
