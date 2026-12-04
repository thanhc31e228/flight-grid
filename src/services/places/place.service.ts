import {
  CreatePlaceRequest,
  UpdatePlaceRequest,
  Place,
} from "../../features/places/place.types";

class PlaceService {
  private readonly baseApi = process.env.REACT_APP_BASE_URL_BACKEND;

  private readonly endpoint = "/api/v1/places";

  private async request<T>(path = "", options: RequestInit = {}): Promise<T> {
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

    const response = await fetch(`${this.baseApi}${this.endpoint}${path}`, {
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

    if (response.status === 204) {
      return undefined as T;
    }

    return (await response.json()) as T;
  }

  // ==================== GET ALL ====================

  getAllPlaces(): Promise<Place[]> {
    return this.request<Place[]>();
  }

  // ==================== GET BY ID ====================

  getPlaceById(id: string): Promise<Place> {
    return this.request<Place>(`/${encodeURIComponent(id)}`);
  }

  // ==================== ADD ====================

  addPlace(data: CreatePlaceRequest): Promise<Place> {
    return this.request<Place>("", {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  // ==================== UPDATE ====================

  updatePlace(id: string, data: UpdatePlaceRequest): Promise<Place> {
    return this.request<Place>(`/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: JSON.stringify(data),
    });
  }

  // ==================== DELETE ====================

  deletePlace(id: string): Promise<void> {
    return this.request<void>(`/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
  }
}

export const placeService = new PlaceService();
