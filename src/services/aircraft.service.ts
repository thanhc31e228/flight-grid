import { websocketService } from "./websocket.service";

import type { AircraftEvent } from "../types/aircraft-event.type";
import { AirCraft, Point } from "../components/MapTiler/types/map.types";

class AircraftService {
  private readonly senderId =
    Math.random().toString(36).slice(2) + Date.now().toString(36);

  connect(onEvent: (event: AircraftEvent) => void) {
    websocketService.connect((message) => {
      const event: AircraftEvent = JSON.parse(message.body);

      // Bỏ qua message do chính mình gửi
      if (event.senderId === this.senderId) return;

      console.log("Received aircraft event:", event);

      onEvent(event);
    });
  }

  addAircraft(aircraft: AirCraft) {
    const event: AircraftEvent = {
      type: "ADD_AIRCRAFT",
      senderId: this.senderId,
      payload: aircraft,
    };

    return websocketService.send("/app/aircraft", event);
  }

  addPoint(aircraftId: string, point: Point) {
    const event: AircraftEvent = {
      type: "ADD_POINT",
      senderId: this.senderId,
      payload: {
        aircraftId,
        point,
      },
    };

    return websocketService.send("/app/aircraft", event);
  }

  disconnect() {
    return websocketService.disconnect();
  }

  isConnected() {
    return websocketService.isConnected();
  }
}

export const aircraftService = new AircraftService();
