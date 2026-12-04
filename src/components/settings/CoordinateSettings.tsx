import { Fragment, useState, useEffect, useRef } from "react";

import { createPortal } from "react-dom";
import { Grid2X2 } from "lucide-react";

import type {
  GridLabelConfig,
  GridMode,
} from "../../features/grid/grid-label.types";

import { validateGridLabels } from "../../features/grid/grid-label.utils";
import { useGridContext } from "../../context/GridContext";

type Props = {
  config: GridLabelConfig;
  readOnly: boolean;
  active?: boolean;

  onSaveLabels: (config: GridLabelConfig) => Promise<void>;
};

type Toast = {
  type: "success" | "error";
  message: string;
};

// ==================== CONFIG ====================

const SIZE = 10;
const TOAST_DURATION = 3500;

// Ô nhập label hàng / cột
const inputClass = `
  h-7 w-full min-w-0 rounded-md border border-gray-300 bg-white px-1
  text-center text-xs font-semibold text-gray-900 outline-none
  placeholder:font-normal placeholder:text-gray-300
  transition-colors
  focus:border-gray-900 focus:ring-1 focus:ring-gray-900
  disabled:cursor-not-allowed disabled:bg-gray-50 disabled:text-gray-400
`;

const btnBase = `
  inline-flex h-7 items-center justify-center rounded px-3
  text-xs font-medium transition-colors
  focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-900
  focus-visible:ring-offset-2
  disabled:cursor-not-allowed disabled:opacity-50
`;

const btnSecondary = `
  ${btnBase}
  border border-gray-300 bg-white text-gray-700
  hover:bg-gray-50
`;

const btnPrimary = `
  ${btnBase}
  bg-gray-900 text-white hover:bg-gray-800
`;

// ==================== COMPONENT ====================

function CoordinateEditor({
  config,
  onSaveLabels,
  readOnly,
  active = true,
}: Props) {
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");

  // Chống gửi request nhiều lần
  const savingRef = useRef(false);

  // Cấu hình đang chờ xác nhận lưu
  const [pendingLabels, setPendingLabels] = useState<GridLabelConfig | null>(
    null,
  );

  const [confirmAnimated, setConfirmAnimated] = useState(false);

  const [toast, setToast] = useState<Toast | null>(null);

  // ==================== LABEL STATE ====================

  const [rowLabels, setRowLabels] = useState<string[]>(() => [
    ...config.rowLabels,
  ]);

  const [colLabels, setColLabels] = useState<string[]>(() => [
    ...config.colLabels,
  ]);

  // ==================== SYNC CONFIG ====================

  // Khi dữ liệu từ server thay đổi,
  // cập nhật lại label hàng và cột
  useEffect(() => {
    setRowLabels([...config.rowLabels]);

    setColLabels([...config.colLabels]);

    setError("");
  }, [config]);

  useEffect(() => {
    if (!active && !savingRef.current) setPendingLabels(null);
  }, [active]);

  // ==================== CONFIRM ANIMATION ====================

  useEffect(() => {
    if (!pendingLabels) {
      setConfirmAnimated(false);

      return;
    }

    const frame = requestAnimationFrame(() => {
      setConfirmAnimated(true);
    });

    return () => cancelAnimationFrame(frame);
  }, [pendingLabels]);

  // ==================== ESC TO CLOSE ====================

  useEffect(() => {
    if (!pendingLabels) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !savingRef.current) {
        setPendingLabels(null);
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [pendingLabels]);

  // ==================== AUTO HIDE TOAST ====================

  useEffect(() => {
    if (!toast) return;

    const timer = setTimeout(() => {
      setToast(null);
    }, TOAST_DURATION);

    return () => clearTimeout(timer);
  }, [toast]);

  // ==================== CHANGE ROW LABEL ====================

  const handleRowChange = (index: number, value: string) => {
    if (readOnly || savingRef.current) return;

    // Mỗi label chỉ chứa một chữ số
    const label = value.replace(/\D/g, "").slice(0, 1);

    setRowLabels((previous) =>
      previous.map((item, i) => (i === index ? label : item)),
    );

    setError("");
  };

  // ==================== CHANGE COLUMN LABEL ====================

  const handleColChange = (index: number, value: string) => {
    if (readOnly || savingRef.current) return;

    const label = value.replace(/\D/g, "").slice(0, 1);

    setColLabels((previous) =>
      previous.map((item, i) => (i === index ? label : item)),
    );

    setError("");
  };

  // ==================== RESET ====================

  // Khôi phục về cấu hình đã lưu trong database
  const handleReset = () => {
    if (readOnly || savingRef.current) return;

    setRowLabels([...config.rowLabels]);

    setColLabels([...config.colLabels]);

    setError("");
  };

  // ==================== REQUEST SAVE ====================

  // Kiểm tra dữ liệu trước khi mở popup xác nhận
  const handleRequestSave = () => {
    if (readOnly || savingRef.current) return;

    const data: GridLabelConfig = {
      rowLabels: rowLabels.map((label) => label.trim()),

      colLabels: colLabels.map((label) => label.trim()),
    };

    // Kiểm tra đủ 10 hàng và 10 cột,
    // đúng định dạng và không trùng label
    const validation = validateGridLabels(data);

    if (validation) {
      setError(validation);

      return;
    }

    setError("");

    // Lưu bản sao cấu hình đang chờ xác nhận
    setPendingLabels(data);
  };

  // ==================== CONFIRM SAVE ====================

  const handleConfirmSave = async () => {
    if (readOnly || !pendingLabels || savingRef.current) {
      return;
    }

    savingRef.current = true;

    setSaving(true);

    setError("");

    setToast(null);

    try {
      // Chỉ gửi 10 label hàng và 10 label cột
      // lên backend, không gửi 100 tọa độ
      await onSaveLabels(pendingLabels);

      // Hook useGridLabels sẽ cập nhật config
      // sau khi backend lưu thành công

      setPendingLabels(null);

      setToast({
        type: "success",
        message: "Đã lưu tọa độ thành công.",
      });
    } catch (err) {
      setPendingLabels(null);

      setToast({
        type: "error",

        message:
          err instanceof Error && err.message
            ? `Lưu tọa độ thất bại: ${err.message}`
            : "Lưu tọa độ thất bại. Vui lòng thử lại.",
      });
    } finally {
      savingRef.current = false;

      setSaving(false);
    }
  };

  // ==================== CANCEL CONFIRM ====================

  const handleCancelConfirm = () => {
    if (savingRef.current) return;

    setPendingLabels(null);
  };

  // ==================== COMPUTED STATE ====================

  const filledCount =
    rowLabels.filter((label) => label.trim()).length +
    colLabels.filter((label) => label.trim()).length;

  const isDirty =
    !readOnly &&
    (rowLabels.some((label, index) => label !== config.rowLabels[index]) ||
      colLabels.some((label, index) => label !== config.colLabels[index]));

  // ==================== RENDER INPUT ====================

  const renderLabelInput = (
    value: string,
    placeholder: string,
    ariaLabel: string,
    onChange: (value: string) => void,
  ) => (
    <input
      type="text"
      inputMode="numeric"
      autoComplete="off"
      value={value}
      maxLength={1}
      disabled={readOnly || saving || pendingLabels !== null}
      onChange={(event) => {
        onChange(event.target.value);
      }}
      onFocus={(event) => {
        // Tự bôi đen label khi click
        // để nhập số mới mà không cần xóa số cũ
        event.currentTarget.select();
      }}
      placeholder={placeholder}
      aria-label={ariaLabel}
      className={inputClass}
    />
  );

  // ==================== RENDER ====================

  return (
    <>
      <section className="w-full max-w-[560px] overflow-hidden rounded-md border border-gray-200 bg-white">
        {/* ==================== HEADER ==================== */}

        <header className="flex items-start gap-2 border-b border-gray-200 px-3 py-2">
          <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-gray-100 text-gray-700">
            <Grid2X2 size={14} />
          </span>

          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-gray-900">
              {readOnly ? "Tọa độ luyện tập" : "Tọa độ chiến đấu"}
            </h3>

            <p className="mt-0.5 text-xs text-gray-500">
              {readOnly
                ? "Cấu hình cố định, chỉ xem, không thể chỉnh sửa."
                : "Đặt tên cho 10 hàng và 10 cột. Tọa độ của mỗi ô là label hàng ghép với label cột."}
            </p>
          </div>
        </header>

        {/* ==================== EDITOR ==================== */}

        <div className="p-3">
          {/* Cuộn ngang khi màn hình nhỏ */}

          <div className="-mx-1 overflow-x-auto px-1 pb-1">
            <div className="grid min-w-[510px] grid-cols-[3.25rem_repeat(10,minmax(0,1fr))] gap-1">
              {/* Góc trên trái */}

              <div className="flex h-7 items-center justify-center text-[10px] text-gray-400">
                Hàng / Cột
              </div>

              {/* ==================== COLUMN LABELS ==================== */}

              {colLabels.map((label, index) => (
                <div key={`col-${index}`} className="min-w-0">
                  {renderLabelInput(
                    label,
                    `${index + 1}`,
                    `Label cột ${index + 1}`,
                    (value) => handleColChange(index, value),
                  )}
                </div>
              ))}

              {/* ==================== ROW LABELS + CELLS ==================== */}

              {rowLabels.map((rowLabel, rowIndex) => (
                <Fragment key={`row-${rowIndex}`}>
                  {/* Label hàng */}

                  {renderLabelInput(
                    rowLabel,
                    `${rowIndex + 1}`,
                    `Label hàng ${rowIndex + 1}`,
                    (value) => handleRowChange(rowIndex, value),
                  )}

                  {/* Sinh 10 tọa độ của hàng hiện tại */}

                  {colLabels.map((colLabel, colIndex) => {
                    const row = rowLabel.trim();

                    const col = colLabel.trim();

                    // Chỉ hiển thị tọa độ khi đủ
                    // cả label hàng và label cột
                    const coordinate = row && col ? `${row}${col}` : "";

                    return (
                      <div
                        key={`${rowIndex}-${colIndex}`}
                        title={coordinate}
                        className={`
                              relative flex h-7 min-w-0
                              items-center justify-center
                              rounded bg-gray-50 px-0.5
                              text-[11px] tabular-nums
                              ${coordinate ? "text-gray-700" : "text-gray-300"}
                            `}
                      >
                        <span>{coordinate || "—"}</span>

                        {/* Giữ nguyên dấu đỏ tại giao điểm
                                hàng 5, 6 và cột 4, 5 */}

                        {rowIndex === 4 && colIndex === 3 && (
                          <span
                            aria-hidden="true"
                            className="
                                    pointer-events-none
                                    absolute -bottom-0.5
                                    -right-0.5 z-10
                                    h-4 w-4
                                    translate-x-1/2
                                    translate-y-1/2
                                    rounded-full
                                    border-2 border-red-600
                                  "
                          />
                        )}
                      </div>
                    );
                  })}
                </Fragment>
              ))}
            </div>
          </div>

          {/* ==================== ERROR ==================== */}

          {error && (
            <div
              role="alert"
              className="
                mt-3 rounded-md border border-red-200
                bg-red-50 px-3 py-2
                text-xs text-red-700
              "
            >
              {error}
            </div>
          )}
        </div>

        {/* ==================== FOOTER ==================== */}

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-200 bg-gray-50 px-3 py-2">
          <div className="flex items-center gap-2">
            <span className="text-xs tabular-nums text-gray-500">
              {filledCount}/{SIZE * 2} label đã nhập
            </span>

            {isDirty && (
              <span className="text-[10px] text-orange-600">Chưa lưu</span>
            )}
          </div>

          {readOnly ? (
            <span className="text-xs text-gray-500">Cố định · Chỉ xem</span>
          ) : (
            <div className="flex gap-2 sm:justify-end">
              {/* Khôi phục */}

              <button
                type="button"
                disabled={saving || !isDirty || pendingLabels !== null}
                onClick={handleReset}
                className={`${btnSecondary} flex-1 sm:flex-none`}
              >
                Khôi phục
              </button>

              {/* Lưu tọa độ */}

              <button
                type="button"
                disabled={saving || !isDirty || pendingLabels !== null}
                onClick={handleRequestSave}
                className={`${btnPrimary} flex-1 sm:flex-none`}
              >
                {saving ? "Đang lưu..." : "Lưu tọa độ"}
              </button>
            </div>
          )}
        </footer>
      </section>

      {/* ==================== CONFIRM POPUP ==================== */}

      {active &&
        !readOnly &&
        pendingLabels &&
        createPortal(
          <div
            className={`
              fixed inset-0 z-[99999]
              flex items-center justify-center
              bg-black/40 p-4
              transition-opacity duration-200
              ${confirmAnimated ? "opacity-100" : "opacity-0"}
            `}
            onClick={handleCancelConfirm}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="coordinate-confirm-title"
              className={`
                w-full max-w-sm rounded-xl
                bg-white p-5 shadow-xl
                transition-all duration-200
                ${
                  confirmAnimated
                    ? "translate-y-0 scale-100 opacity-100"
                    : "translate-y-2 scale-95 opacity-0"
                }
              `}
              onClick={(event) => event.stopPropagation()}
            >
              <h4
                id="coordinate-confirm-title"
                className="text-base font-semibold text-gray-900"
              >
                Xác nhận lưu tọa độ
              </h4>

              <p className="mt-1.5 text-sm text-gray-600">
                Bạn có chắc muốn thay đổi toàn bộ tọa độ không? Cấu hình tọa độ
                cũ sẽ bị ghi đè.
              </p>

              {/* Preview dữ liệu chuẩn bị lưu */}

              <div className="mt-4 space-y-2 rounded-md bg-gray-50 px-3 py-2 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <span className="shrink-0 text-gray-500">Label hàng</span>

                  <span className="text-right font-medium tabular-nums text-gray-800">
                    {pendingLabels.rowLabels.join(" ")}
                  </span>
                </div>

                <div className="flex items-start justify-between gap-2">
                  <span className="shrink-0 text-gray-500">Label cột</span>

                  <span className="text-right font-medium tabular-nums text-gray-800">
                    {pendingLabels.colLabels.join(" ")}
                  </span>
                </div>

                <div className="border-t border-gray-200 pt-2 text-center font-medium text-gray-700">
                  {pendingLabels.rowLabels[0]}
                  {pendingLabels.colLabels[0]}

                  {" … "}

                  {pendingLabels.rowLabels[SIZE - 1]}
                  {pendingLabels.colLabels[SIZE - 1]}
                </div>
              </div>

              {/* Popup buttons */}

              <div className="mt-5 flex justify-end gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleCancelConfirm}
                  className={btnSecondary}
                >
                  Hủy
                </button>

                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleConfirmSave()}
                  className={btnPrimary}
                >
                  {saving ? "Đang lưu..." : "Xác nhận"}
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}

      {/* ==================== TOAST ==================== */}

      {active &&
        toast &&
        createPortal(
          <div
            role="status"
            className={`
              fixed right-4 top-4 z-[100000]
              flex max-w-sm items-start gap-2.5
              rounded-lg border px-4 py-3
              text-sm shadow-lg
              ${
                toast.type === "success"
                  ? "border-gray-200 bg-white text-gray-900"
                  : "border-red-200 bg-red-50 text-red-700"
              }
            `}
          >
            <span aria-hidden="true" className="font-semibold">
              {toast.type === "success" ? "✓" : "⚠"}
            </span>

            <span className="flex-1">{toast.message}</span>

            <button
              type="button"
              aria-label="Đóng thông báo"
              onClick={() => setToast(null)}
              className="
                -mr-1 px-1 text-lg leading-none
                opacity-50 hover:opacity-100
              "
            >
              ×
            </button>
          </div>,
          document.body,
        )}
    </>
  );
}
export default function CoordinateSettings() {
  const {
    gridMode,
    setGridMode,
    primaryConfig,
    secondaryConfig,
    saveGridLabels,
    isLoading,
    isSaving,
    error,
  } = useGridContext();

  // Chỉ chọn bộ tọa độ để xem, chưa áp dụng lên bản đồ.
  const [selectedMode, setSelectedMode] = useState<GridMode>(gridMode);
  const isSecondary = selectedMode === "secondary";
  const isApplied = selectedMode === gridMode;
  const canApply =
    !isSaving && !isApplied && (isSecondary || primaryConfig !== null);

  const handleApply = () => {
    if (!canApply) return;
    setGridMode(selectedMode);
  };

  return (
    <div className="w-full max-w-[560px] space-y-2">
      <div className="rounded-md border border-gray-200 bg-white p-2">
        <div role="group" aria-label="Xem hệ tọa độ" className="flex gap-1">
          <button
            type="button"
            aria-pressed={!isSecondary}
            disabled={isSaving}
            onClick={() => setSelectedMode("primary")}
            className={`${btnBase} ${!isSecondary ? "bg-gray-900 text-white" : "text-gray-600 hover:bg-gray-100"}`}
          >
            Tọa độ chiến đấu
          </button>
          <button
            type="button"
            aria-pressed={isSecondary}
            disabled={isSaving}
            onClick={() => setSelectedMode("secondary")}
            className={`${btnBase} ${isSecondary ? "bg-gray-900 text-white" : "text-gray-600 hover:bg-gray-100"}`}
          >
            Tọa độ luyện tập
          </button>
        </div>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 pt-2">
          <span className="text-xs text-gray-600" role="status">
            Đang áp dụng:{" "}
            <strong>
              {gridMode === "primary" ? "Tọa độ chiến đấu" : "Tọa độ luyện tập"}
            </strong>
          </span>
          <button
            type="button"
            disabled={!canApply}
            onClick={handleApply}
            className={btnPrimary}
          >
            {isApplied ? "Đang áp dụng" : "Áp dụng tọa độ"}
          </button>
        </div>
        {!isSecondary && (
          <p className="mt-1 text-[11px] text-gray-500">
            Chỉ áp dụng cấu hình đã lưu. Hãy lưu nếu vừa chỉnh sửa label.
          </p>
        )}
      </div>

      {primaryConfig ? (
        <div hidden={isSecondary}>
          <CoordinateEditor
            config={primaryConfig}
            onSaveLabels={saveGridLabels}
            readOnly={false}
            active={!isSecondary}
          />
        </div>
      ) : !isSecondary ? (
        <div
          className={`p-3 text-xs ${isLoading ? "text-gray-500" : "text-red-600"}`}
        >
          {isLoading
            ? "Đang tải tọa độ..."
            : error || "Không thể tải cấu hình tọa độ"}
        </div>
      ) : null}

      {isSecondary && (
        <CoordinateEditor
          key="secondary"
          config={secondaryConfig}
          onSaveLabels={saveGridLabels}
          readOnly
        />
      )}
    </div>
  );
}
