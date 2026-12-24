import { Client, type IMessage } from "@stomp/stompjs";
import SockJS from "sockjs-client";
import {
  PUBLIC_CHAT_PAGE_SIZE,
  PRIVATE_CHAT_PAGE_SIZE,
  type ChatMessage,
  type ChatTarget,
  type ChatHistoryResponse,
  type SendChatRequest,
  type ChatUser,
  type ChatDeleteResponse,
  type ChatPublicStateResponse,
} from "./chat.types";

interface ChatSocketCallbacks {
  onConnected: () => void;
  onDisconnected: () => void;
  onMessage: (message: ChatMessage) => void;
  onPublicCleared: (result: ChatDeleteResponse) => void;
  onError: (message: string) => void;
}

class ChatService {
  private getBaseUrl(baseUrl: string): string {
    return baseUrl.replace(/\/+$/, "");
  }

  private getToken(): string {
    return localStorage.getItem("accessToken") ?? "";
  }

  private parseDeleteResponse(value: unknown): ChatDeleteResponse {
    const id = (value as Partial<ChatDeleteResponse> | null)?.deletedThroughId;
    if (typeof id !== "number" || !Number.isSafeInteger(id) || id < 0) {
      throw new Error("Mốc xóa tin nhắn không hợp lệ");
    }
    return { deletedThroughId: id };
  }

  private async request<T>(
    baseUrl: string,
    path: string,
    method: "GET" | "DELETE",
    errorMessage: string,
    signal?: AbortSignal,
  ): Promise<T> {
    const response = await fetch(`${this.getBaseUrl(baseUrl)}${path}`, {
      method,
      headers: { Authorization: `Bearer ${this.getToken()}` },
      cache: "no-store",
      signal,
    });
    if (!response.ok) {
      if (response.status === 403)
        throw new Error("Bạn không có quyền thực hiện thao tác này");
      if (response.status === 401)
        throw new Error("Phiên đăng nhập không hợp lệ hoặc đã hết hạn");
      throw new Error(`${errorMessage} (${response.status})`);
    }
    return response.json() as Promise<T>;
  }

  // Ket noi STOMP chat, bao gom su kien admin xoa chat chung.
  connect(baseUrl: string, callbacks: ChatSocketCallbacks): Client {
    const client = new Client({
      webSocketFactory: () =>
        new SockJS(
          `${this.getBaseUrl(baseUrl)}/ws?token=${encodeURIComponent(this.getToken())}`,
        ),
      reconnectDelay: 5000,
      heartbeatIncoming: 10000,
      heartbeatOutgoing: 10000,
      debug: () => {},
    });

    const handleMessage = (frame: IMessage) => {
      try {
        callbacks.onMessage(JSON.parse(frame.body) as ChatMessage);
      } catch {
        callbacks.onError("Dữ liệu tin nhắn không hợp lệ");
      }
    };

    client.onConnect = () => {
      client.subscribe("/topic/chat/public", handleMessage);
      client.subscribe("/user/queue/chat", handleMessage);
      client.subscribe("/topic/chat/public-cleared", (frame) => {
        try {
          callbacks.onPublicCleared(
            this.parseDeleteResponse(JSON.parse(frame.body)),
          );
        } catch {
          callbacks.onError("Dữ liệu xóa Chat chung không hợp lệ");
        }
      });
      client.subscribe("/user/queue/chat-errors", (frame) => {
        try {
          const error = JSON.parse(frame.body) as { message?: string };
          callbacks.onError(error.message ?? "Không thể gửi tin nhắn");
        } catch {
          callbacks.onError("Không thể gửi tin nhắn");
        }
      });
      callbacks.onConnected();
    };
    client.onWebSocketClose = () => callbacks.onDisconnected();
    client.onStompError = (frame) => {
      callbacks.onError(frame.headers.message ?? "Lỗi kết nối WebSocket");
    };
    client.activate();
    return client;
  }

  send(client: Client | null, target: ChatTarget, content: string): void {
    if (!client?.connected) throw new Error("Chưa kết nối máy chủ");
    const request: SendChatRequest = {
      type: target.type,
      content: content.trim(),
      ...(target.type === "PRIVATE"
        ? { receiverUsername: target.username }
        : {}),
    };
    client.publish({
      destination: "/app/chat.send",
      body: JSON.stringify(request),
    });
  }

  // Cursor pagination: public 20, private 50. No unbounded history request.
  async getHistory(
    baseUrl: string,
    target: ChatTarget,
    beforeId: number | null = null,
    signal?: AbortSignal,
  ): Promise<ChatHistoryResponse> {
    const path =
      target.type === "PUBLIC"
        ? "/api/v1/chat/public"
        : `/api/v1/chat/private/${encodeURIComponent(target.username)}`;
    const params = new URLSearchParams({
      size: String(
        target.type === "PUBLIC"
          ? PUBLIC_CHAT_PAGE_SIZE
          : PRIVATE_CHAT_PAGE_SIZE,
      ),
    });
    if (beforeId !== null) params.set("beforeId", String(beforeId));
    return this.request<ChatHistoryResponse>(
      baseUrl,
      `${path}?${params.toString()}`,
      "GET",
      "Không thể tải tin nhắn",
      signal,
    );
  }

  async getContacts(
    baseUrl: string,
    signal?: AbortSignal,
  ): Promise<ChatUser[]> {
    return this.request<ChatUser[]>(
      baseUrl,
      "/api/v1/chat/contacts",
      "GET",
      "Không thể tải danh sách liên hệ",
      signal,
    );
  }

  // Search the server-side directory, not just previously opened contacts.
  async searchUsers(
    baseUrl: string,
    keyword: string,
    signal?: AbortSignal,
  ): Promise<ChatUser[]> {
    const value = keyword.trim();
    if (!value) return [];
    const params = new URLSearchParams({ keyword: value });
    return this.request<ChatUser[]>(
      baseUrl,
      `/api/v1/chat/users?${params}`,
      "GET",
      "Không thể tìm kiếm người dùng",
      signal,
    );
  }

  // Verify a recipient, including one selected from a historical public message.
  async getChatUser(
    baseUrl: string,
    username: string,
    signal?: AbortSignal,
  ): Promise<ChatUser> {
    const params = new URLSearchParams({ username });
    const result = await this.request<ChatUser>(
      baseUrl,
      `/api/v1/chat/users/lookup?${params}`,
      "GET",
      "Không tìm thấy người dùng hoặc không thể mở cuộc trò chuyện",
      signal,
    );
    if (
      !result ||
      typeof result.username !== "string" ||
      !result.username.trim()
    ) {
      throw new Error("Dữ liệu người dùng không hợp lệ");
    }
    return result;
  }

  async deletePrivateConversation(
    baseUrl: string,
    username: string,
    signal?: AbortSignal,
  ): Promise<ChatDeleteResponse> {
    const value = await this.request<unknown>(
      baseUrl,
      `/api/v1/chat/private/${encodeURIComponent(username)}`,
      "DELETE",
      "Không thể xóa cuộc trò chuyện",
      signal,
    );
    return this.parseDeleteResponse(value);
  }

  // Metadata only: does not load any public messages.
  async getPublicState(
    baseUrl: string,
    signal?: AbortSignal,
  ): Promise<ChatPublicStateResponse> {
    const value = await this.request<ChatPublicStateResponse>(
      baseUrl,
      "/api/v1/chat/public/state",
      "GET",
      "Không thể tải trạng thái Chat chung",
      signal,
    );
    const cutoff = this.parseDeleteResponse(value);
    if (typeof value.canClear !== "boolean")
      throw new Error("Dữ liệu phân quyền Chat chung không hợp lệ");
    return { ...cutoff, canClear: value.canClear };
  }

  async clearPublicConversation(
    baseUrl: string,
    signal?: AbortSignal,
  ): Promise<ChatDeleteResponse> {
    const value = await this.request<unknown>(
      baseUrl,
      "/api/v1/chat/public",
      "DELETE",
      "Không thể xóa Chat chung",
      signal,
    );
    return this.parseDeleteResponse(value);
  }
}

export const chatService = new ChatService();
