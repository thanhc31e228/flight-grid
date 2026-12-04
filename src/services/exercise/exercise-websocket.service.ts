import { Client, type IMessage, type StompSubscription } from "@stomp/stompjs";

import SockJS from "sockjs-client";

class ExerciseWebSocketService {
  private client: Client | null = null;

  private subscription: StompSubscription | null = null;

  private exerciseId: string | null = null;

  private readonly baseApi = process.env.REACT_APP_BASE_URL_BACKEND;

  private onMessage: ((message: IMessage) => void) | null = null;

  private onConnected: (() => void) | null = null;

  // =====================================
  // CONNECT
  // =====================================

  connect(
    exerciseId: string,
    onMessage: (message: IMessage) => void,
    onConnected?: () => void,
  ) {
    this.exerciseId = exerciseId;
    this.onMessage = onMessage;
    this.onConnected = onConnected ?? null;

    if (this.client?.active) {
      if (this.client.connected) {
        this.subscribe();
        this.onConnected?.();
      }

      return;
    }

    if (!this.baseApi) {
      console.error("[EXERCISE WS] Thiếu BASE_URL_BACKEND");
      return;
    }

    if (!localStorage.getItem("accessToken")?.trim()) {
      console.warn("[EXERCISE WS] Không có accessToken");
      return;
    }

    const client = new Client({
      webSocketFactory: () => {
        const token = localStorage.getItem("accessToken") ?? "";

        return new SockJS(
          `${this.baseApi}/ws?token=${encodeURIComponent(token)}`,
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

        console.log("[EXERCISE WS] Connected");

        this.subscription = null;

        this.subscribe();

        this.onConnected?.();
      },

      onDisconnect: () => {
        console.log("[EXERCISE WS] Disconnected");
      },

      onStompError: (frame) => {
        console.error("[EXERCISE STOMP ERROR]", frame.headers.message);
      },

      onWebSocketError: (error) => {
        console.error("[EXERCISE WS ERROR]", error);
      },

      onWebSocketClose: () => {
        if (this.client !== client) return;

        this.subscription = null;

        console.log("[EXERCISE WS] Closed");
      },
    });

    this.client = client;

    client.activate();
  }

  // =====================================
  // SUBSCRIBE
  // =====================================

  private subscribe() {
    const client = this.client;
    const exerciseId = this.exerciseId;

    if (!client?.connected || !exerciseId) return;

    this.unsubscribe();

    const destination = `/topic/exercise/${encodeURIComponent(exerciseId)}`;

    this.subscription = client.subscribe(destination, (message) => {
      if (this.client !== client) return;

      if (this.exerciseId !== exerciseId) return;

      this.onMessage?.(message);
    });

    console.log("[EXERCISE WS] Subscribed", destination);
  }

  // =====================================
  // UNSUBSCRIBE
  // =====================================

  private unsubscribe() {
    const subscription = this.subscription;

    this.subscription = null;

    if (subscription && this.client?.connected) {
      subscription.unsubscribe();
    }
  }

  // =====================================
  // SEND
  // =====================================

  send(destination: string, data: unknown): boolean {
    const client = this.client;

    if (!client?.connected) {
      console.warn("[EXERCISE WS] Chưa kết nối");

      return false;
    }

    try {
      client.publish({
        destination,
        body: JSON.stringify(data),
      });

      return true;
    } catch (error) {
      console.error("[EXERCISE WS SEND ERROR]", error);

      return false;
    }
  }

  // =====================================
  // CONNECTION STATUS
  // =====================================

  isConnected(): boolean {
    return this.client?.connected ?? false;
  }

  // =====================================
  // LEAVE EXERCISE
  // =====================================

  leave() {
    this.unsubscribe();

    this.exerciseId = null;
    this.onMessage = null;
    this.onConnected = null;
  }

  // =====================================
  // DISCONNECT
  // =====================================

  async disconnect(): Promise<void> {
    this.leave();

    const client = this.client;

    this.client = null;

    await client?.deactivate();
  }
}

export const exerciseWebsocketService = new ExerciseWebSocketService();
