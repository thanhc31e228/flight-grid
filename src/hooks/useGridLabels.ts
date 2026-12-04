import { useCallback, useEffect, useMemo, useState, useRef } from "react";

import type {
  GridLabelConfig,
  GridMode,
} from "../features/grid/grid-label.types";

import {
  buildGridLabels,
  validateGridLabels,
  SECONDARY_GRID_CONFIG,
} from "../features/grid/grid-label.utils";

import { gridLabelService } from "../services/grid/grid-label.service";

export function useGridLabels() {
  // Mặc định mở ứng dụng ở tọa độ chính.
  const [gridMode, setMode] = useState<GridMode>("primary");

  // Chỉ cấu hình chính lấy từ database.
  const [primaryConfig, setPrimaryConfig] = useState<GridLabelConfig | null>(
    null,
  );

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");

  const savingRef = useRef(false);

  // ==================== LOAD PRIMARY ====================

  useEffect(() => {
    const controller = new AbortController();

    const loadGridLabels = async () => {
      setIsLoading(true);
      setError("");

      try {
        const result = await gridLabelService.getGridLabels(controller.signal);

        if (controller.signal.aborted) return;

        const validation = validateGridLabels(result);
        if (validation) throw new Error(validation);

        setPrimaryConfig(result);
      } catch (err) {
        if (controller.signal.aborted) return;

        setError(
          err instanceof Error ? err.message : "Không thể tải cấu hình tọa độ",
        );
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    };

    void loadGridLabels();

    return () => controller.abort();
  }, []);

  // ==================== SWITCH ====================

  const setGridMode = useCallback(
    (mode: GridMode) => {
      if (savingRef.current) return;
      if (mode === "primary" && !primaryConfig) return;
      setMode(mode);
    },
    [primaryConfig],
  );

  const toggleGridMode = useCallback(() => {
    if (savingRef.current) return;

    setGridMode(gridMode === "primary" ? "secondary" : "primary");
  }, [gridMode, setGridMode]);

  // config và gridLabels luôn là bộ đang được chọn.
  const secondaryConfig = SECONDARY_GRID_CONFIG;

  const config = gridMode === "primary" ? primaryConfig : secondaryConfig;

  const gridLabels = useMemo(() => {
    return config ? buildGridLabels(config) : [];
  }, [config]);

  const labelInput = useMemo(() => gridLabels.join(" "), [gridLabels]);

  // ==================== SAVE PRIMARY ====================

  const saveGridLabels = useCallback(
    async (data: GridLabelConfig): Promise<void> => {
      // API này chỉ lưu cấu hình chính, bất kể hệ đang áp dụng.
      if (!primaryConfig) {
        throw new Error("Chưa tải được cấu hình tọa độ chính.");
      }

      if (savingRef.current) {
        throw new Error("Đang lưu cấu hình tọa độ");
      }

      const validation = validateGridLabels(data);
      if (validation) throw new Error(validation);

      savingRef.current = true;
      setIsSaving(true);
      setError("");

      try {
        const updated = await gridLabelService.updateGridLabels(data);

        const validation = validateGridLabels(updated);
        if (validation) throw new Error(validation);

        setPrimaryConfig(updated);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Không thể lưu tọa độ");
        throw err;
      } finally {
        savingRef.current = false;
        setIsSaving(false);
      }
    },
    [primaryConfig],
  );

  return {
    gridMode,
    setGridMode,
    toggleGridMode,

    primaryConfig,
    secondaryConfig,

    config,
    gridLabels,
    labelInput,

    saveGridLabels,

    isLoading,
    isSaving,
    error,
  };
}
