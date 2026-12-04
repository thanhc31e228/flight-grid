import type { GridLabelConfig } from "./grid-label.types";

export const GRID_SIZE = 10;

// Tọa độ phụ cố định, không chỉnh sửa
export const SECONDARY_GRID_CONFIG: GridLabelConfig = {
  rowLabels: "4193608257".split(""),
  colLabels: "7682140953".split(""),
};

// Sinh 100 tọa độ từ label hàng và cột
export function buildGridLabels(config: GridLabelConfig): string[] {
  return config.rowLabels.flatMap((row) =>
    config.colLabels.map((col) => `${row}${col}`),
  );
}

// Kiểm tra cấu hình tọa độ
export function validateGridLabels(config: GridLabelConfig): string | null {
  if (
    !config ||
    !Array.isArray(config.rowLabels) ||
    !Array.isArray(config.colLabels)
  ) {
    return "Cấu hình tọa độ không hợp lệ.";
  }

  const { rowLabels, colLabels } = config;

  if (rowLabels.length !== GRID_SIZE || colLabels.length !== GRID_SIZE) {
    return "Phải nhập đủ 10 hàng và 10 cột.";
  }

  const allLabels = [...rowLabels, ...colLabels];

  if (
    allLabels.some(
      (label) => typeof label !== "string" || !/^[0-9]$/.test(label),
    )
  ) {
    return "Mỗi label phải là một chữ số từ 0 đến 9.";
  }

  if (new Set(rowLabels).size !== GRID_SIZE) {
    return "Label hàng không được trùng nhau.";
  }

  if (new Set(colLabels).size !== GRID_SIZE) {
    return "Label cột không được trùng nhau.";
  }

  return null;
}
