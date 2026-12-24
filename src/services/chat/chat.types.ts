export type ChatMessageType = "PUBLIC" | "PRIVATE";

export interface ChatMessage {
  id: number;
  type: ChatMessageType;
  conversationKey: string;
  senderId: string;
  senderUsername: string;
  senderFullName: string;
  receiverId: string | null;
  receiverUsername: string | null;
  content: string;
  createdAt: string;
}

export interface SendChatRequest {
  type: ChatMessageType;
  receiverUsername?: string;
  content: string;
}

export interface ChatHistoryResponse {
  messages: ChatMessage[];
  nextBeforeId: number | null;
  hasMore: boolean;
  deletedThroughId: number;
}

export interface ChatDeleteResponse {
  deletedThroughId: number;
}

export interface ChatPublicStateResponse extends ChatDeleteResponse {
  canClear: boolean;
}

export interface ChatUser {
  username: string;
  fullName?: string;
}

export type ChatTarget =
  | { type: "PUBLIC" }
  | { type: "PRIVATE"; username: string };

export const PUBLIC_CHAT: ChatTarget = { type: "PUBLIC" };
export const PUBLIC_CHAT_PAGE_SIZE = 20;
export const PRIVATE_CHAT_PAGE_SIZE = 50;

export function getChatKey(target: ChatTarget): string {
  return target.type === "PUBLIC" ? "PUBLIC" : `PRIVATE:${target.username}`;
}
