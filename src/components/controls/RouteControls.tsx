import { useState } from "react";

import { Undo2, Trash2, Equal, RefreshCw } from "lucide-react";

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

  const [statusPending, setStatusPending] = useState(false);

  const [statusError, setStatusError] = useState("");

  const {
    aircrafts,
    selectedAircraftId,
    undoPoint,
    clearPoints,
    canEditAircraft,
    updateStatus,
  } = useActiveAircrafts();

  // ======================================
  // MÁY BAY ĐANG CHỌN
  // ======================================

  const selectedAircraft = aircrafts.find(
    (item) => item.id === selectedAircraftId,
  );

  const count = selectedAircraft?.points.length ?? 0;

  const isLost = selectedAircraft?.status === "LOST";

  // ======================================
  // KIỂM TRA QUYỀN
  // ======================================

  const canEdit = !!selectedAircraft && canEditAircraft(selectedAircraft.id);

  const isExerciseLocked = isExerciseMode && (!isRecording || isPlayback);

  const disabled =
    isExerciseLocked ||
    !selectedAircraft ||
    count === 0 ||
    !canEdit ||
    statusPending;

  const disabledReason = statusPending
    ? "Đang cập nhật trạng thái"
    : isExerciseMode && isPlayback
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
  // HOÀN TÁC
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
  // XÓA TẤT CẢ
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
  // MẤT DẤU / BẮT LẠI DẤU
  // ======================================

  const handleToggleStatus = async () => {
    if (disabled || !selectedAircraft) return;

    setStatusPending(true);

    setStatusError("");

    try {
      const success = await updateStatus(
        selectedAircraft.id,
        isLost ? "ACTIVE" : "LOST",
      );

      if (!success) {
        throw new Error("Không thể cập nhật trạng thái Tốp");
      }
    } catch (error) {
      setStatusError(
        error instanceof Error
          ? error.message
          : "Không thể cập nhật trạng thái",
      );
    } finally {
      setStatusPending(false);
    }
  };

  // ======================================
  // RENDER
  // ======================================

  return (
    <div className="space-y-1.5">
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

        <button
          type="button"
          onClick={handleToggleStatus}
          disabled={disabled}
          aria-pressed={isLost}
          title={
            disabled
              ? disabledReason
              : isLost
                ? "Bắt lại dấu Tốp"
                : "Đánh dấu mất tiêu"
          }
          className={`
            ${buttonClass}
            col-span-2

            ${
              isLost
                ? "border-gray-500 bg-gray-50"
                : "enabled:hover:border-red-200 enabled:hover:bg-red-50 enabled:hover:text-red-600"
            }
          `}
        >
          {isLost ? (
            <RefreshCw size={14} className="shrink-0" />
          ) : (
            <Equal size={16} className="shrink-0" />
          )}

          {statusPending
            ? "Đang cập nhật..."
            : isLost
              ? "Bắt lại dấu"
              : "Mất tiêu"}
        </button>
      </div>

      {statusError && (
        <p role="alert" className="text-xs text-red-600">
          {statusError}
        </p>
      )}
    </div>
  );
}
