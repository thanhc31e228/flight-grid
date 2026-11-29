import { Client, type IMessage } from "@stomp/stompjs";
import SockJS from "sockjs-client";

class WebSocketService {
  private client: Client | null = null;

  private baseApi = process.env.REACT_APP_BASE_URL_BACKEND;
  connect(onMessage: (message: IMessage) => void) {
    if (this.client?.active) return;
    const token = localStorage.getItem("accessToken");

    if (!token) {
      console.warn("[WS] Không có accessToken");
      return;
    }

    const client = new Client({
      webSocketFactory: () =>
        new SockJS(`${this.baseApi}/ws?token=${encodeURIComponent(token)}`),

      reconnectDelay: 3000,

      debug: (message) => {
        console.log("[STOMP]", message);
      },
      onConnect: () => {
        console.log("WebSocket connected");

        client.subscribe("/topic/aircraft", (message) => {
          console.log("[WS RECEIVE]", JSON.parse(message.body));

          onMessage(message);
        });

        console.log("[WS] Subscribed /topic/aircraft");
      },

      onDisconnect: () => {
        console.log("WebSocket disconnected");
      },

      onStompError: (frame) => {
        console.error("STOMP error:", frame);
      },

      onWebSocketClose: () => {
        console.log("WebSocket closed");
      },
    });
    this.client = client;
    this.client.activate();
  }

  send(destination: string, data: unknown) {
    if (!this.client?.connected) {
      console.warn("WebSocket chưa kết nối");
      return false;
    }
    console.log("[WS SEND]", destination, data);
    this.client.publish({
      destination,
      body: JSON.stringify(data),
    });

    return true;
  }

  isConnected() {
    return this.client?.connected ?? false;
  }

  disconnect() {
    const client = this.client;

    this.client = null;

    return client?.deactivate();
  }
}

export const websocketService = new WebSocketService();
