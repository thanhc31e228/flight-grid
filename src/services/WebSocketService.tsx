import { Client, StompSubscription } from "@stomp/stompjs";
import SockJS from "sockjs-client";

import type { AircraftWebSocketEvent } from "./aircraft-websocket.types";

const baseApi = process.env.REACT_APP_BASE_URL_BACKEND;

export class WebSocketService {
  private client: Client;

  private aircraftSubscription: StompSubscription | null = null;
  private onAircraftEvent?: (event: AircraftWebSocketEvent) => void;
  constructor() {
    this.client = new Client({
      webSocketFactory: () => {
        const token = localStorage.getItem("accessToken");

        const url = `${baseApi}/ws?token=${encodeURIComponent(token ?? "")}`;

        return new SockJS(url, undefined, {
          transports: ["websocket"],
          timeout: 5000,
        });
      },

      reconnectDelay: 5000,
      heartbeatIncoming: 4000,
      heartbeatOutgoing: 4000,
    });

    this.client.onConnect = () => {
      console.log("🟢 WebSocket connected");

      this.subscribeAircraftEvents(this.onAircraftEvent);
    };

    this.client.onDisconnect = () => {
      console.log("🟡 WebSocket disconnected");
    };

    this.client.onStompError = (frame) => {
      console.error("🔴 STOMP error:", frame.headers["message"]);
      console.error(frame.body);
    };

    this.client.onWebSocketError = (error) => {
      console.error("🔴 WebSocket error:", error);
    };
  }

  connect(onAircraftEvent: (event: AircraftWebSocketEvent) => void): void {
    this.onAircraftEvent = onAircraftEvent;

    if (!this.client.active) {
      this.client.activate();
    }
  }

  disconnect(): void {
    this.unsubscribeAircraftEvents();
    this.client.deactivate();
  }

  get connected(): boolean {
    return this.client.connected;
  }

  // =====================================
  // AIRCRAFT REALTIME
  // =====================================

  subscribeAircraftEvents(
    onMessage?: (event: AircraftWebSocketEvent) => void,
  ): void {
    if (!this.client.connected) return;

    this.unsubscribeAircraftEvents();

    this.aircraftSubscription = this.client.subscribe(
      "/topic/aircraft",
      (message) => {
        if (!message.body) return;

        try {
          const event: AircraftWebSocketEvent = JSON.parse(message.body);
          onMessage?.(event);
        } catch (error) {
          console.error("WebSocket parse error:", error);
        }
      },
    );
  }

  unsubscribeAircraftEvents(): void {
    this.aircraftSubscription?.unsubscribe();
    this.aircraftSubscription = null;
  }
}

export const webSocketService = new WebSocketService();

export default webSocketService;
