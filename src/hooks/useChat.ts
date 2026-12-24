import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import type { Client } from "@stomp/stompjs";
import { chatService } from "../services/chat/chat.service";
import {
  PUBLIC_CHAT,
  getChatKey,
  type ChatMessage,
  type ChatTarget,
  type ChatHistoryResponse,
  type ChatUser,
} from "../services/chat/chat.types";

interface ChatThread {
  messages: ChatMessage[];
  unread: number;
  loading: boolean;
  hasMore: boolean;
  nextBeforeId: number | null;
  error: string | null;
  // Last successful latest-history request and its newest confirmed ID.
  historyVersion: number | null;
  historyNewestId: number | null;
}

interface ChatState {
  open: boolean;
  target: ChatTarget;
  threads: Record<string, ChatThread>;
  deletedThrough: Record<string, number>;
}

const EMPTY_THREAD: ChatThread = {
  messages: [],
  unread: 0,
  loading: false,
  hasMore: false,
  nextBeforeId: null,
  error: null,
  historyVersion: null,
  historyNewestId: null,
};

const INITIAL_STATE: ChatState = {
  open: false,
  target: PUBLIC_CHAT,
  threads: {},
  deletedThrough: {},
};

type ChatAction =
  | { type: "SET_OPEN"; open: boolean }
  | { type: "SELECT"; target: ChatTarget }
  | { type: "MESSAGE"; message: ChatMessage; username: string }
  | { type: "LOADING"; key: string }
  | {
      type: "HISTORY";
      key: string;
      history: ChatHistoryResponse;
      latest: boolean;
      username: string;
      version: number;
    }
  | { type: "CLEAR_PUBLIC"; deletedThroughId: number; username: string }
  | { type: "ERROR"; key: string; error: string }
  | {
      type: "DELETE_PRIVATE";
      key: string;
      deletedThroughId: number;
      username: string;
    };

function mergeMessages(
  previous: ChatMessage[],
  incoming: ChatMessage[],
): ChatMessage[] {
  const messages = new Map<number, ChatMessage>();
  previous.forEach((message) => messages.set(message.id, message));
  incoming.forEach((message) => messages.set(message.id, message));
  return Array.from(messages.values()).sort((a, b) => a.id - b.id);
}

function updateThread(
  state: ChatState,
  key: string,
  patch: Partial<ChatThread>,
): ChatState {
  return {
    ...state,
    threads: {
      ...state.threads,
      [key]: { ...(state.threads[key] ?? EMPTY_THREAD), ...patch },
    },
  };
}

// Apply the server watermark even if an older REST/WS message arrives later.
function applyPublicCutoff(
  state: ChatState,
  deletedThroughId: number,
  username: string,
): ChatState {
  if (
    !Number.isSafeInteger(deletedThroughId) ||
    deletedThroughId <= (state.deletedThrough.PUBLIC ?? 0)
  )
    return state;
  const thread = state.threads.PUBLIC ?? EMPTY_THREAD;
  const remaining = thread.messages.filter(
    (message) => message.id > deletedThroughId,
  );
  const hasMore =
    thread.hasMore &&
    thread.nextBeforeId !== null &&
    thread.nextBeforeId > deletedThroughId;
  const next = updateThread(state, "PUBLIC", {
    messages: remaining,
    unread: Math.min(
      thread.unread,
      remaining.filter((message) => message.senderUsername !== username).length,
    ),
    hasMore,
    nextBeforeId: hasMore ? thread.nextBeforeId : null,
    historyNewestId:
      thread.historyNewestId !== null &&
      thread.historyNewestId > deletedThroughId
        ? thread.historyNewestId
        : null,
  });
  return {
    ...next,
    deletedThrough: { ...state.deletedThrough, PUBLIC: deletedThroughId },
  };
}

function chatReducer(state: ChatState, action: ChatAction): ChatState {
  switch (action.type) {
    case "SET_OPEN": {
      const next = { ...state, open: action.open };
      return action.open
        ? updateThread(next, getChatKey(state.target), { unread: 0 })
        : next;
    }
    case "SELECT": {
      const key = getChatKey(action.target);
      const target =
        key === getChatKey(state.target) ? state.target : action.target;
      return updateThread({ ...state, target }, key, { unread: 0 });
    }
    case "MESSAGE": {
      const { message, username } = action;
      const isMine = message.senderUsername === username;
      let target: ChatTarget = PUBLIC_CHAT;
      if (message.type === "PRIVATE") {
        if (!isMine && message.receiverUsername !== username) return state;
        const other = isMine
          ? message.receiverUsername
          : message.senderUsername;
        if (!other) return state;
        target = { type: "PRIVATE", username: other };
      }
      const key = getChatKey(target);
      // Ignore an old WebSocket event arriving after the conversation was cleared.
      if (message.id <= (state.deletedThrough[key] ?? 0)) return state;
      const thread = state.threads[key] ?? EMPTY_THREAD;
      if (thread.messages.some((item) => item.id === message.id)) return state;
      const isViewing = state.open && getChatKey(state.target) === key;
      return updateThread(state, key, {
        messages: mergeMessages(thread.messages, [message]),
        unread: thread.unread + (!isMine && !isViewing ? 1 : 0),
      });
    }
    case "LOADING":
      return updateThread(state, action.key, { loading: true, error: null });
    case "CLEAR_PUBLIC":
      return applyPublicCutoff(state, action.deletedThroughId, action.username);
    case "HISTORY": {
      // Reconcile the watermark from REST, including clears while offline.
      if (action.key === "PUBLIC") {
        state = applyPublicCutoff(
          state,
          action.history.deletedThroughId ?? 0,
          action.username,
        );
      }
      // Also honor a private deletion made on another device when REST returns it.
      const serverCutoff = action.history.deletedThroughId ?? 0;
      if (
        action.key !== "PUBLIC" &&
        Number.isSafeInteger(serverCutoff) &&
        serverCutoff > (state.deletedThrough[action.key] ?? 0)
      ) {
        state = {
          ...state,
          deletedThrough: {
            ...state.deletedThrough,
            [action.key]: serverCutoff,
          },
        };
      }
      const thread = state.threads[action.key] ?? EMPTY_THREAD;
      const cutoff = state.deletedThrough[action.key] ?? 0;
      const { history } = action;
      const incoming = history.messages.filter(
        (message) => message.id > cutoff,
      );
      let cached = thread.messages.filter((message) => message.id > cutoff);
      let hasMore =
        history.hasMore &&
        history.nextBeforeId !== null &&
        history.nextBeforeId > cutoff;
      let nextBeforeId = hasMore ? history.nextBeforeId : null;
      let historyNewestId =
        thread.historyNewestId !== null && thread.historyNewestId > cutoff
          ? thread.historyNewestId
          : null;

      if (action.latest) {
        // Preserve already loaded pages on a refresh if the latest page overlaps
        // the last confirmed REST page. WS-only messages do not prove overlap.
        const overlaps =
          historyNewestId !== null &&
          incoming.some((message) => message.id === historyNewestId);

        if (overlaps) {
          const oldHasMore =
            thread.hasMore &&
            thread.nextBeforeId !== null &&
            thread.nextBeforeId > cutoff;
          hasMore = hasMore && oldHasMore;
          nextBeforeId = hasMore
            ? Math.min(history.nextBeforeId!, thread.nextBeforeId!)
            : null;
        } else if (incoming.length > 0) {
          // Reconnect after a long outage: avoid merging disjoint pages and
          // silently skipping the gap. Start at the newest page instead.
          const oldestId = Math.min(...incoming.map((message) => message.id));
          cached = cached.filter((message) => message.id >= oldestId);
        }

        historyNewestId =
          incoming.length > 0
            ? Math.max(...incoming.map((message) => message.id))
            : null;
      }

      const merged = mergeMessages(cached, incoming);
      return updateThread(state, action.key, {
        messages: merged,
        unread: Math.min(
          thread.unread,
          merged.filter((message) => message.senderUsername !== action.username)
            .length,
        ),
        nextBeforeId,
        hasMore,
        historyVersion: action.latest ? action.version : thread.historyVersion,
        historyNewestId,
        loading: false,
        error: null,
      });
    }
    case "ERROR":
      return updateThread(state, action.key, {
        loading: false,
        error: action.error,
      });
    case "DELETE_PRIVATE": {
      const cutoff = Math.max(
        state.deletedThrough[action.key] ?? 0,
        action.deletedThroughId,
      );
      const threads = { ...state.threads };
      const thread = threads[action.key];
      const remaining = (thread?.messages ?? []).filter(
        (message) => message.id > cutoff,
      );
      delete threads[action.key];
      // Preserve a genuinely new message that arrived while the DELETE was pending.
      if (remaining.length > 0 && thread) {
        threads[action.key] = {
          ...EMPTY_THREAD,
          messages: remaining,
          unread: Math.min(
            thread.unread,
            remaining.filter((m) => m.senderUsername !== action.username)
              .length,
          ),
        };
      }
      const wasSelected = getChatKey(state.target) === action.key;
      if (wasSelected && state.open) {
        threads.PUBLIC = { ...(threads.PUBLIC ?? EMPTY_THREAD), unread: 0 };
      }
      return {
        ...state,
        target: wasSelected ? PUBLIC_CHAT : state.target,
        threads,
        deletedThrough: { ...state.deletedThrough, [action.key]: cutoff },
      };
    }
    default:
      return state;
  }
}

export function useChat(baseUrl: string, username: string) {
  const [state, dispatch] = useReducer(chatReducer, INITIAL_STATE);
  const [connected, setConnected] = useState(false);
  const [connectionVersion, setConnectionVersion] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [contacts, setContacts] = useState<ChatUser[]>([]);
  const [contactsLoading, setContactsLoading] = useState(false);
  const [contactsError, setContactsError] = useState<string | null>(null);
  const [contactsRetry, setContactsRetry] = useState(0);
  const [canClearPublic, setCanClearPublic] = useState(false);
  const [publicStateError, setPublicStateError] = useState<string | null>(null);
  const [publicStateRetry, setPublicStateRetry] = useState(0);
  const clientRef = useRef<Client | null>(null);
  const requestsRef = useRef(new Map<string, AbortController>());
  const contactsRequestRef = useRef<AbortController | null>(null);
  const deletionRef = useRef(new Map<string, AbortController>());

  useEffect(() => {
    let active = true;
    const client = chatService.connect(baseUrl, {
      onConnected: () => {
        if (!active) return;
        setConnected(true);
        setError(null);
        setConnectionVersion((value) => value + 1);
      },
      onDisconnected: () => {
        if (active) setConnected(false);
      },
      onMessage: (message) => {
        if (active) dispatch({ type: "MESSAGE", message, username });
      },
      onPublicCleared: (result) => {
        if (active)
          dispatch({
            type: "CLEAR_PUBLIC",
            deletedThroughId: result.deletedThroughId,
            username,
          });
      },
      onError: (message) => {
        if (active) setError(message);
      },
    });
    clientRef.current = client;
    return () => {
      active = false;
      clientRef.current = null;
      void client.deactivate();
    };
  }, [baseUrl, username]);

  // Load only the public watermark/permission on login and reconnect, not message history.
  useEffect(() => {
    const controller = new AbortController();
    setCanClearPublic(false);
    setPublicStateError(null);
    void (async () => {
      try {
        const result = await chatService.getPublicState(
          baseUrl,
          controller.signal,
        );
        if (controller.signal.aborted) return;
        setCanClearPublic(result.canClear);
        dispatch({
          type: "CLEAR_PUBLIC",
          deletedThroughId: result.deletedThroughId,
          username,
        });
      } catch (err) {
        if (!controller.signal.aborted) {
          setPublicStateError(
            err instanceof Error
              ? err.message
              : "Không thể tải trạng thái Chat chung",
          );
        }
      }
    })();
    return () => controller.abort();
  }, [baseUrl, username, connectionVersion, publicStateRetry]);

  // Reload contacts on login, reconnect and successful deletion.
  useEffect(() => {
    const controller = new AbortController();
    contactsRequestRef.current = controller;
    setContactsLoading(true);
    setContactsError(null);
    void (async () => {
      try {
        const result = await chatService.getContacts(
          baseUrl,
          controller.signal,
        );
        if (!controller.signal.aborted) setContacts(result);
      } catch (err) {
        if (!controller.signal.aborted) {
          setContactsError(
            err instanceof Error
              ? err.message
              : "Không thể tải danh sách liên hệ",
          );
        }
      } finally {
        if (!controller.signal.aborted) setContactsLoading(false);
        if (contactsRequestRef.current === controller)
          contactsRequestRef.current = null;
      }
    })();
    return () => controller.abort();
  }, [baseUrl, username, connectionVersion, contactsRetry]);

  const loadHistory = useCallback(
    async (target: ChatTarget, beforeId: number | null = null) => {
      const key = getChatKey(target);
      const previousRequest = requestsRef.current.get(key);
      if (previousRequest) return;
      const controller = new AbortController();
      requestsRef.current.set(key, controller);
      dispatch({ type: "LOADING", key });
      try {
        const history = await chatService.getHistory(
          baseUrl,
          target,
          beforeId,
          controller.signal,
        );
        if (!controller.signal.aborted)
          dispatch({
            type: "HISTORY",
            key,
            history,
            latest: beforeId === null,
            username,
            version: connectionVersion,
          });
      } catch (err) {
        if (!controller.signal.aborted) {
          dispatch({
            type: "ERROR",
            key,
            error:
              err instanceof Error
                ? err.message
                : "Không thể tải lịch sử tin nhắn",
          });
        }
      } finally {
        if (requestsRef.current.get(key) === controller)
          requestsRef.current.delete(key);
      }
    },
    [baseUrl, username, connectionVersion],
  );

  useEffect(() => {
    const requests = requestsRef.current;
    const deletions = deletionRef.current;
    return () => {
      requests.forEach((controller) => controller.abort());
      requests.clear();
      deletions.forEach((controller) => controller.abort());
      deletions.clear();
    };
  }, [baseUrl, username]);

  const key = getChatKey(state.target);
  const thread = state.threads[key] ?? EMPTY_THREAD;

  // The ChatProvider remains mounted while the window is minimized. A loaded
  // thread keeps all its pages and its cursor until a real refresh is needed.
  useEffect(() => {
    if (!state.open || thread.loading || thread.error !== null) return;
    if (thread.historyVersion === connectionVersion) return;
    void loadHistory(state.target);
  }, [
    state.open,
    state.target,
    thread.loading,
    thread.error,
    thread.historyVersion,
    connectionVersion,
    loadHistory,
  ]);

  const deletePrivateConversation = useCallback(
    async (otherUsername: string): Promise<void> => {
      if (!otherUsername || otherUsername === username)
        throw new Error("Cuộc trò chuyện không hợp lệ");
      const key = getChatKey({ type: "PRIVATE", username: otherUsername });
      if (deletionRef.current.has(key))
        throw new Error("Đang xóa cuộc trò chuyện");
      const controller = new AbortController();
      deletionRef.current.set(key, controller);
      try {
        const result = await chatService.deletePrivateConversation(
          baseUrl,
          otherUsername,
          controller.signal,
        );
        if (controller.signal.aborted) throw new Error("Thao tác đã bị hủy");
        // Cancel stale responses that might restore the deleted history or contact.
        requestsRef.current.get(key)?.abort();
        requestsRef.current.delete(key);
        contactsRequestRef.current?.abort();
        setContacts((previous) =>
          previous.filter((contact) => contact.username !== otherUsername),
        );
        dispatch({
          type: "DELETE_PRIVATE",
          key,
          deletedThroughId: result.deletedThroughId,
          username,
        });
        setContactsRetry((value) => value + 1);
        setError(null);
      } finally {
        if (deletionRef.current.get(key) === controller)
          deletionRef.current.delete(key);
      }
    },
    [baseUrl, username],
  );

  const clearPublicConversation = useCallback(async (): Promise<void> => {
    if (!canClearPublic) throw new Error("Bạn không có quyền xóa Chat chung");
    const key = "PUBLIC";
    if (deletionRef.current.has(key)) throw new Error("Đang xóa Chat chung");
    const controller = new AbortController();
    deletionRef.current.set(key, controller);
    try {
      const result = await chatService.clearPublicConversation(
        baseUrl,
        controller.signal,
      );
      if (controller.signal.aborted) throw new Error("Thao tác đã bị hủy");
      // The WebSocket event and DELETE response may arrive in either order.
      // The reducer handles both safely, keeping any newer messages.
      dispatch({
        type: "CLEAR_PUBLIC",
        deletedThroughId: result.deletedThroughId,
        username,
      });
      setError(null);
    } finally {
      if (deletionRef.current.get(key) === controller)
        deletionRef.current.delete(key);
    }
  }, [baseUrl, username, canClearPublic]);

  // Stable callbacks let the widget debounce/abort lookup without restarting on every message.
  const searchUsers = useCallback(
    async (keyword: string, signal?: AbortSignal) => {
      const users = await chatService.searchUsers(baseUrl, keyword, signal);
      return users.filter(
        (user) => user.username && user.username !== username,
      );
    },
    [baseUrl, username],
  );

  const getChatUser = useCallback(
    async (otherUsername: string, signal?: AbortSignal) => {
      if (!otherUsername.trim() || otherUsername === username) {
        throw new Error("Người nhận không hợp lệ");
      }
      const user = await chatService.getChatUser(
        baseUrl,
        otherUsername,
        signal,
      );
      if (user.username === username)
        throw new Error("Không thể nhắn tin cho chính mình");
      return user;
    },
    [baseUrl, username],
  );

  const send = (value: string): boolean => {
    const content = value.trim();
    if (!content) return false;
    if (content.length > 2000) {
      setError("Tin nhắn không được quá 2000 ký tự");
      return false;
    }
    try {
      chatService.send(clientRef.current, state.target, content);
      setError(null);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể gửi tin nhắn");
      return false;
    }
  };

  const unreadCount = Object.values(state.threads).reduce(
    (sum, item) => sum + item.unread,
    0,
  );
  const privateUsernames = Object.keys(state.threads)
    .filter((item) => item.startsWith("PRIVATE:"))
    .map((item) => item.slice("PRIVATE:".length));

  const loadMore = () => {
    if (thread.loading || !thread.hasMore || thread.nextBeforeId === null)
      return;
    void loadHistory(state.target, thread.nextBeforeId);
  };

  return {
    ...state,
    thread,
    connected,
    error,
    unreadCount,
    privateUsernames,
    contacts,
    contactsLoading,
    contactsError,
    searchUsers,
    getChatUser,
    reloadContacts: () => setContactsRetry((value) => value + 1),
    deletePrivateConversation,
    canClearPublic,
    publicStateError,
    reloadPublicState: () => setPublicStateRetry((value) => value + 1),
    clearPublicConversation,
    send,
    loadMore,
    reload: () => loadHistory(state.target),
    clearError: () => setError(null),
    setOpen: (open: boolean) => dispatch({ type: "SET_OPEN", open }),
    select: (target: ChatTarget) => dispatch({ type: "SELECT", target }),
  };
}
