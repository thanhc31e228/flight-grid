import { Undo2, Trash2 } from "lucide-react";
import { useAirCraftContext } from "../../context/MakerContext";
import { useUser } from "../../context/UserContext";

const buttonClass = `
  flex h-8 min-w-0 items-center justify-center gap-1.5
  rounded border border-gray-300 bg-white px-2
  text-xs font-medium text-gray-700
  hover:bg-gray-100
  focus:outline-none focus-visible:ring-1
  focus-visible:ring-gray-500
  disabled:cursor-not-allowed disabled:opacity-40
  disabled:hover:bg-white
`;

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

  // Hoàn tác
  const handleUndo = () => {
    if (disabled || !selectedAircraft || !user) return;

    undoPoint(selectedAircraft.id);
  };

  // Xóa tất cả
  const handleClear = () => {
    if (disabled || !selectedAircraft || !user) return;

    clearPoints(selectedAircraft.id);
  };

  return (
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
        <Undo2 size={14} className="shrink-0" />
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
        className={`${buttonClass} enabled:hover:border-red-200 enabled:hover:bg-red-50 enabled:hover:text-red-600`}
      >
        <Trash2 size={14} className="shrink-0" />
        Xóa tất cả
      </button>
    </div>
  );
}
