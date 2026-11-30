import { Client, type IMessage } from "@stomp/stompjs";
import SockJS from "sockjs-client";

class WebSocketService {
  private client: Client | null = null;

  private readonly baseApi = process.env.REACT_APP_BASE_URL_BACKEND;

  private onMessage: ((message: IMessage) => void) | null = null;

  // =====================================
  // CONNECT
  // =====================================

  connect(onMessage: (message: IMessage) => void) {
    this.onMessage = onMessage;

    if (this.client?.active) return;

    if (!this.baseApi) {
      console.error("[WS] Chưa cấu hình BASE_URL_BACKEND");
      return;
    }

    const token = localStorage.getItem("accessToken");

    if (!token?.trim()) {
      console.warn("[WS] Không có accessToken");
      return;
    }

    const client = new Client({
      webSocketFactory: () => {
        // Lấy token mới nhất mỗi lần reconnect
        const accessToken = localStorage.getItem("accessToken") ?? "";

        return new SockJS(
          `${this.baseApi}/ws?token=${encodeURIComponent(accessToken)}`,
        );
      },

      reconnectDelay: 3000,

      heartbeatIncoming: 10000,
      heartbeatOutgoing: 10000,

      beforeConnect: () => {
        if (!localStorage.getItem("accessToken")?.trim()) {
          void client.deactivate();
        }
      },

      onConnect: () => {
        // Bỏ qua client cũ nếu đã disconnect
        if (this.client !== client) return;

        console.log("[WS] Connected");

        client.subscribe("/topic/aircraft", (message) => {
          if (this.client !== client) return;

          this.onMessage?.(message);
        });

        console.log("[WS] Subscribed /topic/aircraft");
      },

      onDisconnect: () => {
        console.log("[WS] Disconnected");
      },

      onStompError: (frame) => {
        console.error("[STOMP ERROR]", frame.headers.message);
      },

      onWebSocketError: (error) => {
        console.error("[WS ERROR]", error);
      },

      onWebSocketClose: () => {
        console.log("[WS] Closed");
      },
    });

    this.client = client;

    client.activate();
  }

  // =====================================
  // SEND
  // =====================================

  send(destination: string, data: unknown): boolean {
    const client = this.client;

    if (!client?.connected) {
      console.warn("[WS] Chưa kết nối");
      return false;
    }

    try {
      client.publish({
        destination,
        body: JSON.stringify(data),
      });

      console.log("[WS SEND]", destination, data);

      return true;
    } catch (error) {
      console.error("[WS SEND ERROR]", error);

      return false;
    }
  }

  // =====================================
  // CHECK CONNECTION
  // =====================================

  isConnected(): boolean {
    return this.client?.connected ?? false;
  }

  // =====================================
  // DISCONNECT
  // =====================================

  disconnect() {
    const client = this.client;

    this.client = null;
    this.onMessage = null;

    return client?.deactivate();
  }
}

export const websocketService = new WebSocketService();
