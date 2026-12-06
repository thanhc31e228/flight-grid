import { websocketService } from "../websocket.service";

import type {
  AirCraft,
  Point,
  CreateAircraftRequest,
  AircraftStatus,
} from "../../types/aircraft.type";

import type { AircraftEvent } from "../../types/aircraft-event.type";

class AircraftService {
  private readonly baseApi = process.env.REACT_APP_BASE_URL_BACKEND;

  private readonly endpoint = "/api/v1/aircrafts";

  // =====================================
  // HTTP REQUEST
  // =====================================

  private async request<T>(
    path: string = "",
    options: RequestInit = {},
  ): Promise<T> {
    if (!this.baseApi) {
      throw new Error("Chưa cấu hình BASE_URL_BACKEND");
    }

    const token = localStorage.getItem("accessToken");

    if (!token?.trim()) {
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
          `Request thất bại (${response.status})`,
      );
    }

    if (response.status === 204) {
      return undefined as T;
    }

    return (await response.json()) as T;
  }

  // =====================================
  // GET ALL AIRCRAFTS
  // =====================================

  getAllAircrafts(): Promise<AirCraft[]> {
    return this.request<AirCraft[]>();
  }

  // =====================================
  // GET MY AIRCRAFTS
  // =====================================

  getMyAircrafts(): Promise<AirCraft[]> {
    return this.request<AirCraft[]>("/mine");
  }

  // =====================================
  // GET AIRCRAFT BY ID
  // =====================================

  getAircraftById(id: string): Promise<AirCraft> {
    return this.request<AirCraft>(`/${encodeURIComponent(id)}`);
  }

  // =====================================
  // CHECK EXISTS
  // =====================================

  existsById(id: string): Promise<boolean> {
    return this.request<boolean>(`/${encodeURIComponent(id)}/exists`);
  }

  // =====================================
  // ADD AIRCRAFT
  // =====================================

  addAircraft(aircraft: CreateAircraftRequest): Promise<AirCraft> {
    return this.request<AirCraft>("", {
      method: "POST",
      body: JSON.stringify(aircraft),
    });
  }

  // =====================================
  // ADD POINT
  // =====================================

  addPoint(aircraftId: string, point: Point): Promise<AirCraft> {
    return this.request<AirCraft>(`/${encodeURIComponent(aircraftId)}/points`, {
      method: "POST",
      body: JSON.stringify(point),
    });
  }

  // =====================================
  // UNDO POINT
  // =====================================

  undoPoint(aircraftId: string): Promise<AirCraft> {
    return this.request<AirCraft>(
      `/${encodeURIComponent(aircraftId)}/points/last`,
      {
        method: "DELETE",
      },
    );
  }
  async updateSpeed(aircraftId: string, speed: number): Promise<AirCraft> {
    return this.request<AirCraft>(`/${encodeURIComponent(aircraftId)}/speed`, {
      method: "PATCH",
      body: JSON.stringify({
        speed,
      }),
    });
  }
  // =====================================
  // DELETE POINT
  // =====================================

  deletePoint(aircraftId: string, pointIndex: number): Promise<AirCraft> {
    return this.request<AirCraft>(
      `/${encodeURIComponent(aircraftId)}/points/${pointIndex}`,
      {
        method: "DELETE",
      },
    );
  }

  // =====================================
  // CLEAR POINTS
  // =====================================

  clearPoints(aircraftId: string): Promise<AirCraft> {
    return this.request<AirCraft>(`/${encodeURIComponent(aircraftId)}/points`, {
      method: "DELETE",
    });
  }

  // =====================================
  // DELETE AIRCRAFT
  // =====================================

  deleteAircraft(aircraftId: string): Promise<void> {
    return this.request<void>(`/${encodeURIComponent(aircraftId)}`, {
      method: "DELETE",
    });
  }

  // =====================================
  // WEBSOCKET CONNECT
  // =====================================

  connect(onEvent: (event: AircraftEvent) => void, onConnected?: () => void) {
    websocketService.connect((message) => {
      try {
        const event: AircraftEvent = JSON.parse(message.body);

        if (!event || typeof event !== "object") {
          return;
        }

        if (
          !event.type ||
          !event.payload ||
          typeof event.userId !== "number" ||
          typeof event.timestamp !== "number"
        ) {
          console.warn("[AIRCRAFT] Event không hợp lệ", event);
          return;
        }

        console.log("[AIRCRAFT RECEIVE]", event);

        // Nhận cả event do chính mình thực hiện
        onEvent(event);
      } catch (error) {
        console.error("[AIRCRAFT RECEIVE ERROR]", error);
      }
    }, onConnected);
  }

  // =====================================
  // CONNECTION STATUS
  // =====================================

  isConnected(): boolean {
    return websocketService.isConnected();
  }

  // =====================================
  // DISCONNECT
  // =====================================

  disconnect(): Promise<void> {
    return websocketService.disconnect();
  }
  // =====================================
  // UPDATE AIRCRAFT STATUS
  // =====================================

  updateStatus(aircraftId: string, status: AircraftStatus): Promise<AirCraft> {
    return this.request<AirCraft>(`/${encodeURIComponent(aircraftId)}/status`, {
      method: "PATCH",

      body: JSON.stringify({
        status,
      }),
    });
  }
}

export const aircraftService = new AircraftService();
