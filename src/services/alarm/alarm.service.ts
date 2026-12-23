import type { Client, IMessage, StompSubscription } from "@stomp/stompjs";

import { speechService } from "../speech.service";

export type AlarmEvent = {
  active: boolean;
  version: number;
  updatedBy?: string;
};

type AlarmState = {
  connected: boolean;
  active: boolean | null;
};

class AlarmService {
  private client: Client | null = null;

  private subscriptions: StompSubscription[] = [];

  private version = -1;

  private listeners = new Set<() => void>();

  private state: AlarmState = {
    connected: false,
    active: null,
  };

  // Lấy trạng thái hiện tại
  getState = (): AlarmState => {
    return this.state;
  };

  // Theo dõi thay đổi trạng thái
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);

    return () => {
      this.listeners.delete(listener);
    };
  };

  private setState(state: AlarmState): void {
    this.state = state;

    this.listeners.forEach((listener) => listener());
  }

  // Sử dụng Client STOMP đang có
  attach(client: Client): void {
    if (this.client === client && this.state.connected) {
      return;
    }

    this.detach();

    this.client = client;

    this.version = -1;

    this.setState({
      connected: true,
      active: null,
    });

    const onMessage = (message: IMessage) => {
      if (this.client !== client) return;

      this.handleMessage(message);
    };

    try {
      // Nhận báo động realtime
      this.subscriptions.push(client.subscribe("/topic/alarm", onMessage));

      // Lấy trạng thái báo động khi mới kết nối
      this.subscriptions.push(client.subscribe("/app/alarm/state", onMessage));

      console.debug("[ALARM] Đã đăng ký WebSocket");
    } catch (error) {
      this.detach(client);

      console.error("[ALARM CONNECT ERROR]", error);
    }
  }

  // Xử lý message từ server
  private handleMessage(message: IMessage): void {
    try {
      const event = JSON.parse(message.body) as AlarmEvent;

      if (
        typeof event.active !== "boolean" ||
        !Number.isSafeInteger(event.version)
      ) {
        return;
      }

      // Bỏ qua message cũ hoặc trùng lặp
      if (event.version <= this.version) return;

      this.version = event.version;

      this.setState({
        connected: true,
        active: event.active,
      });

      console.debug("[ALARM EVENT]", event);

      if (event.active) {
        this.playSiren();
      } else {
        speechService.stopSiren();
      }
    } catch (error) {
      console.error("[ALARM MESSAGE ERROR]", error);
    }
  }

  // Phát âm thanh tại máy nhận
  private playSiren(): void {
    void speechService.startSiren().catch((error) => {
      console.error("[ALARM AUDIO ERROR]", error);
    });
  }

  // Mở khóa âm thanh khi người dùng tương tác
  unlockAudio = (): void => {
    void speechService
      .unlock()
      .then(() => {
        if (this.state.active === true) {
          this.playSiren();
        }
      })
      .catch(console.error);
  };

  // Gửi yêu cầu báo động lên server
  setAlarm(active: boolean): boolean {
    if (!this.client?.connected) {
      console.warn("[ALARM] WebSocket chưa kết nối");

      return false;
    }

    this.client.publish({
      destination: "/app/alarm",
      body: JSON.stringify({
        active,
      }),
    });

    return true;
  }

  // Bật / tắt báo động
  toggle(): boolean {
    if (this.state.active === null) return false;

    return this.setAlarm(!this.state.active);
  }

  // Ngắt đăng ký khi mất kết nối
  detach(client?: Client): void {
    if (client && this.client !== client) return;

    const current = this.client;

    this.client = null;

    if (current?.connected) {
      for (const subscription of this.subscriptions) {
        try {
          subscription.unsubscribe();
        } catch {
          // Kết nối đã đóng
        }
      }
    }

    this.subscriptions = [];

    this.version = -1;

    speechService.stopSiren();

    this.setState({
      connected: false,
      active: null,
    });
  }
}

export const alarmService = new AlarmService();
