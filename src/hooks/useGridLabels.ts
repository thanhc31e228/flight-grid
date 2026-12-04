import { useCallback, useEffect, useMemo, useState, useRef } from "react";

import type { GridLabelConfig } from "../features/grid/grid-label.types";

import {
  buildGridLabels,
  validateGridLabels,
} from "../features/grid/grid-label.utils";

import { gridLabelService } from "../services/grid/grid-label.service";

export function useGridLabels() {
  const [config, setConfig] = useState<GridLabelConfig | null>(null);

  const [isLoading, setIsLoading] = useState(true);

  const [isSaving, setIsSaving] = useState(false);

  const [error, setError] = useState("");

  const savingRef = useRef(false);

  // ==================== LOAD ====================

  useEffect(() => {
    const controller = new AbortController();

    const loadGridLabels = async () => {
      setIsLoading(true);
      setError("");

      try {
        const result = await gridLabelService.getGridLabels(controller.signal);

        if (controller.signal.aborted) return;

        const validation = validateGridLabels(result);

        if (validation) {
          throw new Error(validation);
        }

        setConfig(result);
      } catch (err) {
        if (controller.signal.aborted) return;

        setError(
          err instanceof Error ? err.message : "Không thể tải cấu hình tọa độ",
        );
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    };

    void loadGridLabels();

    return () => controller.abort();
  }, []);

  // ==================== GENERATE LABELS ====================

  const gridLabels = useMemo(() => {
    if (!config) return [];

    return buildGridLabels(config);
  }, [config]);

  // Tương thích với code đang sử dụng labelInput
  const labelInput = useMemo(() => {
    return gridLabels.join(" ");
  }, [gridLabels]);

  // ==================== SAVE ====================

  const saveGridLabels = useCallback(
    async (data: GridLabelConfig): Promise<void> => {
      if (savingRef.current) {
        throw new Error("Đang lưu cấu hình tọa độ");
      }

      const validation = validateGridLabels(data);

      if (validation) {
        throw new Error(validation);
      }

      savingRef.current = true;

      setIsSaving(true);
      setError("");

      try {
        const updated = await gridLabelService.updateGridLabels(data);

        const validation = validateGridLabels(updated);

        if (validation) {
          throw new Error(validation);
        }

        // Chỉ cập nhật sau khi backend lưu thành công
        setConfig(updated);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Không thể lưu tọa độ");

        // Truyền lỗi ra component để hiển thị toast
        throw err;
      } finally {
        savingRef.current = false;
        setIsSaving(false);
      }
    },
    [],
  );

  return {
    config,
    gridLabels,
    labelInput,

    saveGridLabels,

    isLoading,
    isSaving,
    error,
  };
}
