import { Undo2, Trash2 } from "lucide-react";

import { useActiveAircrafts } from "../../hooks/useActiveAircrafts";
import { useExerciseContext } from "../../context/ExerciseContext";
import { useAppMode } from "../AppModeContext";

const buttonClass = `
  flex h-8 min-w-0 items-center justify-center gap-1.5
  rounded border border-gray-300 bg-white px-2
  text-xs font-medium text-gray-700
  hover:bg-gray-100
  focus:outline-none
  focus-visible:ring-1
  focus-visible:ring-gray-500
  disabled:cursor-not-allowed
  disabled:opacity-40
  disabled:hover:bg-white
`;

export default function RouteControls() {
  const { isExerciseMode } = useAppMode();

  const { isRecording, isPlayback } = useExerciseContext();

  const {
    aircrafts,
    selectedAircraftId,
    undoPoint,
    clearPoints,
    canEditAircraft,
  } = useActiveAircrafts();

  // ======================================
  // MÁY BAY ĐANG CHỌN
  // ======================================

  const selectedAircraft = aircrafts.find(
    (item) => item.id === selectedAircraftId,
  );

  const count = selectedAircraft?.points.length ?? 0;

  // ======================================
  // KIỂM TRA QUYỀN CHỈNH SỬA
  // ======================================

  const canEdit = !!selectedAircraft && canEditAircraft(selectedAircraft.id);

  const isExerciseLocked = isExerciseMode && (!isRecording || isPlayback);

  const disabled =
    isExerciseLocked || !selectedAircraft || count === 0 || !canEdit;

  const disabledReason =
    isExerciseMode && isPlayback
      ? "Không thể chỉnh sửa khi đang phát bài tập"
      : isExerciseMode && !isRecording
        ? "Hãy chuyển sang chế độ chỉnh sửa bài tập"
        : !selectedAircraft
          ? "Chưa chọn Tốp"
          : !canEdit
            ? "Bạn không có quyền chỉnh sửa Tốp này"
            : count === 0
              ? "Tốp chưa có tọa độ"
              : "";

  // ======================================
  // HOÀN TÁC TỌA ĐỘ
  // ======================================

  const handleUndo = async () => {
    if (disabled || !selectedAircraft) return;

    try {
      await undoPoint(selectedAircraft.id);
    } catch (error) {
      console.error("[UNDO POINT]", error);
    }
  };

  // ======================================
  // XÓA TOÀN BỘ TỌA ĐỘ
  // ======================================

  const handleClear = async () => {
    if (disabled || !selectedAircraft) return;

    const modeLabel = isExerciseMode ? "bài tập" : "Live";

    const confirmed = window.confirm(
      `Xóa toàn bộ ${count} tọa độ của Tốp ${selectedAircraft.id} trong chế độ ${modeLabel}?`,
    );

    if (!confirmed) return;

    try {
      await clearPoints(selectedAircraft.id);
    } catch (error) {
      console.error("[CLEAR POINTS]", error);
    }
  };

  // ======================================
  // RENDER
  // ======================================

  return (
    <div className="grid grid-cols-2 gap-1.5">
      <button
        type="button"
        onClick={handleUndo}
        disabled={disabled}
        title={disabled ? disabledReason : "Hoàn tác tọa độ cuối cùng"}
        className={buttonClass}
      >
        <Undo2 size={14} className="shrink-0" />
        Hoàn tác
      </button>

      <button
        type="button"
        onClick={handleClear}
        disabled={disabled}
        title={disabled ? disabledReason : "Xóa tất cả tọa độ"}
        className={`
          ${buttonClass}
          enabled:hover:border-red-200
          enabled:hover:bg-red-50
          enabled:hover:text-red-600
        `}
      >
        <Trash2 size={14} className="shrink-0" />
        Xóa tất cả
      </button>
    </div>
  );
}
