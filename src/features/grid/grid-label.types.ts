export interface GridLabelConfig {
  rowLabels: string[];
  colLabels: string[];
}

export type UpdateGridLabelRequest = GridLabelConfig;

// Hệ tọa độ
export type GridMode = "primary" | "secondary";
