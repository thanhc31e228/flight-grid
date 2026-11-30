import { websocketService } from "../websocket.service";

import type {
  AircraftAction,
  AircraftEvent,
} from "../../types/aircraft-event.type";

class AircraftService {
  private readonly senderId =
    Math.random().toString(36).slice(2) + Date.now().toString(36);

  private readonly destination = "/app/aircraft";

  // =====================================
  // CONNECT
  // =====================================

  connect(onEvent: (event: AircraftEvent) => void) {
    websocketService.connect((message) => {
      try {
        const event: AircraftEvent = JSON.parse(message.body);

        if (!event || typeof event !== "object") {
          return;
        }

        if (!event.type || !event.payload || !event.senderId) {
          console.warn("[AIRCRAFT] Event không hợp lệ");
          return;
        }

        // Không xử lý lại event của chính client
        if (event.senderId === this.senderId) return;

        console.log("[AIRCRAFT RECEIVE]", event);

        onEvent(event);
      } catch (error) {
        console.error("[AIRCRAFT RECEIVE ERROR]", error);
      }
    });
  }

  // =====================================
  // SEND ACTION
  // =====================================

  send(action: AircraftAction): boolean {
    const event: AircraftEvent = {
      ...action,
      senderId: this.senderId,
    };

    return websocketService.send(this.destination, event);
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

  disconnect() {
    return websocketService.disconnect();
  }
}

export const aircraftService = new AircraftService();
