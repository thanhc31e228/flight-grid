import { Client, type IMessage } from "@stomp/stompjs";
import SockJS from "sockjs-client";
import { alarmService } from "./alarm/alarm.service";

class WebSocketService {
  private client: Client | null = null;

  private readonly baseApi = process.env.REACT_APP_BASE_URL_BACKEND;

  private onMessage: ((message: IMessage) => void) | null = null;

  private onConnected: (() => void) | null = null;

  // =====================================
  // CONNECT
  // =====================================

  connect(onMessage: (message: IMessage) => void, onConnected?: () => void) {
    this.onMessage = onMessage;
    this.onConnected = onConnected ?? null;

    if (this.client?.active) {
      if (this.client.connected) {
        this.onConnected?.();
      }
      return;
    }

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
        if (this.client !== client) return;

        if (this.client) {
          alarmService.attach(this.client);
        }
        console.log("[WS] Connected");

        client.subscribe("/topic/aircraft", (message) => {
          if (this.client !== client) return;

          this.onMessage?.(message);
        });

        console.log("[WS] Subscribed /topic/aircraft");

        // Đồng bộ dữ liệu sau khi kết nối
        this.onConnected?.();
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
        alarmService.detach();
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

  async disconnect(): Promise<void> {
    const client = this.client;
    alarmService.detach();
    this.client = null;
    this.onMessage = null;
    this.onConnected = null;

    await client?.deactivate();
  }
}

export const websocketService = new WebSocketService();
