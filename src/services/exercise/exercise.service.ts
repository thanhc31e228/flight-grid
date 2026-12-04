import { Client } from "@stomp/stompjs";
import SockJS from "sockjs-client";

import type { ExerciseEvent } from "../../types/exercise-event.type";

class ExerciseService {
  private client: Client | null = null;

  private readonly baseApi = process.env.REACT_APP_BASE_URL_BACKEND;

  readonly senderId = crypto.randomUUID();

  connect(
    onEvent: (event: ExerciseEvent) => void,
    onConnected?: (connected: boolean) => void,
  ) {
    if (this.client?.active) return;

    if (!this.baseApi) return;

    const client = new Client({
      webSocketFactory: () =>
        new SockJS(
          `${this.baseApi}/ws?token=${encodeURIComponent(
            localStorage.getItem("accessToken") ?? "",
          )}`,
        ),

      reconnectDelay: 3000,

      heartbeatIncoming: 10000,
      heartbeatOutgoing: 10000,

      onConnect: () => {
        if (this.client !== client) return;

        client.subscribe("/topic/exercise", (message) => {
          try {
            const event: ExerciseEvent = JSON.parse(message.body);

            if (event.senderId === this.senderId) return;

            console.log("[EXERCISE RECEIVE]", event);

            onEvent(event);
          } catch (error) {
            console.error("[EXERCISE RECEIVE ERROR]", error);
          }
        });

        onConnected?.(true);
      },

      onWebSocketClose: () => {
        onConnected?.(false);
      },

      onStompError: (frame) => {
        console.error("[EXERCISE STOMP ERROR]", frame);
      },
    });

    this.client = client;
    client.activate();
  }

  publish(event: Omit<ExerciseEvent, "senderId" | "timestamp">): boolean {
    if (!this.client?.connected) return false;

    const message: ExerciseEvent = {
      ...event,
      senderId: this.senderId,
      timestamp: Date.now(),
    };

    try {
      this.client.publish({
        destination: "/app/exercise/share",
        body: JSON.stringify(message),
      });

      console.log("[EXERCISE SEND]", message);

      return true;
    } catch (error) {
      console.error("[EXERCISE SEND ERROR]", error);
      return false;
    }
  }

  isConnected(): boolean {
    return this.client?.connected ?? false;
  }

  async disconnect(): Promise<void> {
    const client = this.client;
    this.client = null;

    await client?.deactivate();
  }
}

export const exerciseService = new ExerciseService();
