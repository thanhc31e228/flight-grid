import type { GridLabelConfig } from "./grid-label.types";

export const GRID_SIZE = 10;

// Sinh 100 tọa độ theo thứ tự hàng, sau đó đến cột
export function buildGridLabels(config: GridLabelConfig): string[] {
  return config.rowLabels.flatMap((row) =>
    config.colLabels.map((col) => `${row}${col}`),
  );
}

// Kiểm tra danh sách label hàng và cột
export function validateGridLabels(config: GridLabelConfig): string | null {
  const { rowLabels, colLabels } = config;

  if (rowLabels.length !== GRID_SIZE || colLabels.length !== GRID_SIZE) {
    return "Phải nhập đủ 10 hàng và 10 cột.";
  }

  const allLabels = [...rowLabels, ...colLabels];

  if (allLabels.some((label) => !/^[0-9]$/.test(label))) {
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
