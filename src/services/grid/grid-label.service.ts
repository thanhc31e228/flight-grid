import type {
  GridLabelConfig,
  UpdateGridLabelRequest,
} from "../../features/grid/grid-label.types";

class GridLabelService {
  private readonly baseApi = process.env.REACT_APP_BASE_URL_BACKEND;

  private readonly endpoint = "/api/v1/grid-labels";

  private async request<T>(options: RequestInit = {}): Promise<T> {
    if (!this.baseApi) {
      throw new Error("Chưa cấu hình BASE_URL_BACKEND");
    }

    const token = localStorage.getItem("accessToken");

    if (!token) {
      throw new Error("Bạn chưa đăng nhập");
    }

    const headers = new Headers(options.headers);

    headers.set("Authorization", `Bearer ${token}`);

    if (options.body) {
      headers.set("Content-Type", "application/json");
    }

    const response = await fetch(`${this.baseApi}${this.endpoint}`, {
      ...options,
      headers,
    });

    if (!response.ok) {
      const error = await response.json().catch(() => null);

      throw new Error(
        error?.message ||
          error?.detail ||
          error?.error ||
          `Request thất bại: ${response.status}`,
      );
    }

    return (await response.json()) as T;
  }

  // ==================== GET ====================

  getGridLabels(signal?: AbortSignal): Promise<GridLabelConfig> {
    return this.request<GridLabelConfig>({
      method: "GET",
      signal,
    });
  }

  // ==================== UPDATE ====================

  updateGridLabels(data: UpdateGridLabelRequest): Promise<GridLabelConfig> {
    return this.request<GridLabelConfig>({
      method: "PUT",
      body: JSON.stringify(data),
    });
  }
}

export const gridLabelService = new GridLabelService();
