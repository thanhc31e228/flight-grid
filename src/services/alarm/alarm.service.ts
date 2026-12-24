import type { Client, IMessage, StompSubscription } from "@stomp/stompjs";

import { speechService } from "../speech.service";

export type AlarmEvent = {
  active: boolean;
  version: number;
  updatedBy?: string | null;
  senderClientId?: string | null;
};

type AlarmState = {
  connected: boolean;
  active: boolean;
  muted: boolean;
  updatedBy: string | null;
  isSender: boolean;
  notificationVisible: boolean;
  version: number;
};

const INITIAL_STATE: AlarmState = {
  connected: false,
  active: false,
  muted: false,
  updatedBy: null,
  isSender: false,
  notificationVisible: false,
  version: -1,
};

class AlarmService {
  private client: Client | null = null;

  private subscription: StompSubscription | null = null;

  private listeners = new Set<() => void>();

  // ID riêng cho từng phiên ứng dụng
  private readonly clientId = Array.from(
    crypto.getRandomValues(new Uint8Array(16)),
    (byte) => byte.toString(16).padStart(2, "0"),
  ).join("");

  private state: AlarmState = { ...INITIAL_STATE };

  getState = (): AlarmState => {
    return this.state;
  };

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

  // Đăng ký nhận báo động qua WebSocket
  attach(client: Client): void {
    if (this.client === client && this.state.connected) {
      return;
    }

    this.detach();

    this.client = client;

    this.setState({
      ...INITIAL_STATE,
      connected: true,
    });

    try {
      this.subscription = client.subscribe("/topic/alarm", (message) => {
        if (this.client !== client) return;

        this.handleMessage(message);
      });
    } catch (error) {
      this.detach(client);

      console.error("[ALARM CONNECT ERROR]", error);
    }
  }

  // Nhận sự kiện báo động
  private handleMessage(message: IMessage): void {
    try {
      const event = JSON.parse(message.body) as AlarmEvent;

      if (event.active !== true || !Number.isSafeInteger(event.version)) {
        return;
      }

      // Bỏ qua sự kiện cũ hoặc trùng lặp
      if (event.version <= this.state.version) return;

      // Xác định có phải máy mình gửi báo động không
      const isSender = event.senderClientId === this.clientId;

      this.setState({
        connected: true,
        active: true,
        muted: false,
        updatedBy: event.updatedBy ?? null,
        isSender,
        notificationVisible: true,
        version: event.version,
      });

      // Cả máy phát và máy nhận đều phát âm thanh
      this.playSiren();

      console.debug("[ALARM EVENT]", {
        ...event,
        isSender,
      });
    } catch (error) {
      console.error("[ALARM MESSAGE ERROR]", error);
    }
  }

  // Phát âm thanh tại máy hiện tại
  private playSiren(): void {
    if (!this.state.active || this.state.muted) {
      return;
    }

    void speechService.startSiren().catch((error) => {
      console.error("[ALARM AUDIO ERROR]", error);
    });
  }

  // Chỉ đóng thông báo, KHÔNG tắt âm thanh
  dismissNotification = (): void => {
    if (!this.state.isSender) return;

    this.setState({
      ...this.state,
      notificationVisible: false,
    });
  };

  // Tắt âm thanh và đóng thông báo tại máy hiện tại
  muteLocal = (): void => {
    if (!this.state.active) return;

    this.setState({
      ...this.state,
      muted: true,
      notificationVisible: false,
    });

    speechService.stopSiren();
  };

  // Mở khóa âm thanh
  unlockAudio = (): void => {
    void speechService
      .unlock()
      .then(() => {
        if (this.state.active && !this.state.muted) {
          this.playSiren();
        }
      })
      .catch(console.error);
  };

  // Chỉ gửi lệnh PHÁT báo động
  setAlarm(active: boolean): boolean {
    if (!active || !this.client?.connected) {
      return false;
    }

    this.client.publish({
      destination: "/app/alarm",
      body: JSON.stringify({
        active: true,
        clientId: this.clientId,
      }),
    });

    return true;
  }

  // Điều khiển nút còi
  toggle(): boolean {
    // Đang phát thì chỉ tắt tại máy hiện tại
    if (this.state.active && !this.state.muted) {
      this.muteLocal();

      return true;
    }

    // Không phát thì gửi đợt báo động mới
    return this.setAlarm(true);
  }

  // Ngắt kết nối
  detach(client?: Client): void {
    if (client && this.client !== client) return;

    if (this.client?.connected) {
      try {
        this.subscription?.unsubscribe();
      } catch {
        // Kết nối đã đóng
      }
    }

    this.subscription = null;

    this.client = null;

    speechService.stopSiren();

    this.setState({ ...INITIAL_STATE });
  }
}

export const alarmService = new AlarmService();
