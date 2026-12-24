import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  ChevronUp,
  Loader2,
  MessageCircle,
  Minus,
  Search,
  Send,
  Trash2,
  UserRound,
  Users,
  X,
} from "lucide-react";

import { useChatContext } from "../../context/ChatContext";
import {
  PUBLIC_CHAT,
  PUBLIC_CHAT_PAGE_SIZE,
  getChatKey,
  type ChatUser,
  type ChatTarget,
} from "../../services/chat/chat.types";
import "./ChatWidget.css";

interface ChatWidgetProps {
  username: string;
  users?: ChatUser[];
}

type DeleteTarget = { type: "PUBLIC" } | { type: "PRIVATE"; user: ChatUser };

function formatTime(value: string): string {
  return new Date(value).toLocaleString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
  });
}

function UnreadBadge({
  count,
  pulse = false,
}: {
  count: number;
  pulse?: boolean;
}) {
  if (count <= 0) return null;

  return (
    <span
      className={`inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-red-600 px-1.5 text-[10px] font-semibold tabular-nums text-white ${
        pulse ? "chat-widget-unread" : ""
      }`}
      aria-label={`${count} tin nhắn chưa đọc`}
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}

export default function ChatWidget({ username, users = [] }: ChatWidgetProps) {
  const chat = useChatContext();
  const [search, setSearch] = useState("");
  const [searchResult, setSearchResult] = useState<{
    keyword: string;
    users: ChatUser[];
    error: string | null;
  } | null>(null);
  const [searchRetry, setSearchRetry] = useState(0);
  const [selectingUser, setSelectingUser] = useState<string | null>(null);
  const [selectionError, setSelectionError] = useState<string | null>(null);
  const selectionRequest = useRef<AbortController | null>(null);
  const { searchUsers, getChatUser } = chat;
  const keyword = search.trim();
  const searching = Boolean(keyword);
  const searchLoading = searching && searchResult?.keyword !== keyword;
  const searchError =
    searching && searchResult?.keyword === keyword ? searchResult.error : null;
  const searchMatches =
    searchResult?.keyword === keyword && !searchError ? searchResult.users : [];

  // Debounce typing and cancel stale searches. An old response must not replace a new query.
  useEffect(() => {
    if (!chat.open || !keyword) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const result = await searchUsers(keyword, controller.signal);
        if (!controller.signal.aborted) {
          setSearchResult({ keyword, users: result, error: null });
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setSearchResult({
            keyword,
            users: [],
            error:
              err instanceof Error
                ? err.message
                : "Không thể tìm kiếm người dùng",
          });
        }
      }
    }, 300);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [chat.open, keyword, searchUsers, searchRetry]);

  const cancelSelection = () => {
    selectionRequest.current?.abort();
    selectionRequest.current = null;
    setSelectingUser(null);
  };

  useEffect(() => () => selectionRequest.current?.abort(), []);

  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [sendMotion, setSendMotion] = useState(0);
  const [selectedContacts, setSelectedContacts] = useState<
    Record<string, ChatUser>
  >({});

  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const deleteBusy = useRef(false);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  // Remember each conversation independently, even when its DOM is unmounted.
  const scrollPositions = useRef(
    new Map<
      string,
      {
        top: number;
        atBottom: boolean;
        cutoff: number;
        anchorId?: string;
        offset?: number;
      }
    >(),
  );
  const previousView = useRef<{
    key: string;
    open: boolean;
    loading: boolean;
    lastId: number | undefined;
  } | null>(null);

  const currentKey = getChatKey(chat.target);
  const draft = drafts[currentKey] ?? "";
  const { messages, loading, hasMore } = chat.thread;
  const lastMessageId = messages[messages.length - 1]?.id;

  const cutoff = chat.deletedThrough[currentKey] ?? 0;

  const rememberScroll = useCallback(() => {
    const element = scrollRef.current;
    if (!element) return;
    const top = element.scrollTop;
    const anchor = Array.from(
      element.querySelectorAll<HTMLElement>("[data-chat-message-id]"),
    ).find((item) => item.offsetTop + item.offsetHeight > top);

    scrollPositions.current.set(currentKey, {
      top,
      atBottom: element.scrollHeight - element.clientHeight - top <= 24,
      cutoff,
      anchorId: anchor?.dataset.chatMessageId,
      offset: anchor ? anchor.offsetTop - top : undefined,
    });
  }, [currentKey, cutoff]);

  // Restore the first visible message when reopening, changing conversations,
  // or prepending older history. Only follow new messages when near the bottom.
  useLayoutEffect(() => {
    const element = scrollRef.current;
    if (!chat.open || !element) return;
    const saved = scrollPositions.current.get(currentKey);

    if (!saved || saved.cutoff !== cutoff || saved.atBottom) {
      element.scrollTop = element.scrollHeight;
    } else {
      const anchor = saved.anchorId
        ? element.querySelector<HTMLElement>(
            `[data-chat-message-id="${saved.anchorId}"]`,
          )
        : null;
      element.scrollTop =
        anchor && saved.offset !== undefined
          ? anchor.offsetTop - saved.offset
          : saved.top;
    }
    rememberScroll();
  }, [chat.open, currentKey, cutoff, messages, loading, rememberScroll]);

  // Chỉ animate các tin mới xuất hiện khi đang xem cùng cuộc trò chuyện.
  // Không animate toàn bộ lịch sử khi mở chat hoặc tải thêm tin cũ.
  useLayoutEffect(() => {
    const previous = previousView.current;
    previousView.current = {
      key: currentKey,
      open: chat.open,
      loading,
      lastId: lastMessageId,
    };

    if (
      !chat.open ||
      !previous?.open ||
      previous.key !== currentKey ||
      previous.loading ||
      loading ||
      lastMessageId === undefined ||
      (previous.lastId !== undefined && lastMessageId <= previous.lastId) ||
      !scrollRef.current
    ) {
      return;
    }

    scrollRef.current
      .querySelectorAll<HTMLElement>("[data-chat-message-id]")
      .forEach((element) => {
        const id = Number(element.dataset.chatMessageId);
        if (previous.lastId === undefined || id > previous.lastId) {
          element.classList.add("chat-widget-message-in");
        }
      });
  }, [chat.open, currentKey, loading, lastMessageId]);

  const handleLoadMore = () => {
    if (loading || !hasMore || !scrollRef.current) return;

    rememberScroll();
    const saved = scrollPositions.current.get(currentKey);
    if (saved) saved.atBottom = false;
    chat.loadMore();
  };

  // Gộp danh sách từ MySQL, danh bạ tùy chọn và cuộc trò chuyện trong phiên.
  const contacts = new Map<string, ChatUser>();
  const directory = new Map(users.map((user) => [user.username, user]));

  const mergeContact = (user: ChatUser) => {
    if (!user.username || user.username === username) return;

    const previous = contacts.get(user.username);
    contacts.set(user.username, {
      username: user.username,
      fullName:
        user.fullName ||
        previous?.fullName ||
        directory.get(user.username)?.fullName,
    });
  };

  chat.contacts.forEach(mergeContact);
  Object.values(selectedContacts).forEach(mergeContact);

  chat.privateUsernames.forEach((name) => {
    const thread =
      chat.threads[getChatKey({ type: "PRIVATE", username: name })];
    const incoming = thread?.messages.find(
      (message) => message.senderUsername === name && message.senderFullName,
    );

    mergeContact({
      username: name,
      fullName: contacts.get(name)?.fullName || incoming?.senderFullName,
    });
  });

  // Keep existing contacts in the sidebar; search results are exclusively from the API.
  const conversationUsernames = new Set(contacts.keys());
  const filteredUsers = searching
    ? Array.from(
        new Map(searchMatches.map((user) => [user.username, user])).values(),
      )
    : Array.from(contacts.values());

  const selectChat = (target: ChatTarget) => {
    cancelSelection();
    rememberScroll();
    chat.select(target);
    chat.clearError();
    setSelectionError(null);
    setSearch("");
    setSearchResult(null);
  };

  // Always verify the account before adding it to the sidebar or selecting it.
  const openPrivateChatForUser = async (contact: ChatUser) => {
    if (!contact.username || contact.username === username) return;
    cancelSelection();
    const controller = new AbortController();
    selectionRequest.current = controller;
    setSelectingUser(contact.username);
    setSelectionError(null);

    try {
      const verified = await getChatUser(contact.username, controller.signal);
      if (controller.signal.aborted) return;
      setSelectedContacts((previous) => ({
        ...previous,
        [verified.username]: verified,
      }));
      selectChat({ type: "PRIVATE", username: verified.username });
      textareaRef.current?.focus();
    } catch (err) {
      if (!controller.signal.aborted) {
        setSelectionError(
          err instanceof Error ? err.message : "Không thể mở cuộc trò chuyện",
        );
      }
    } finally {
      if (selectionRequest.current === controller) {
        selectionRequest.current = null;
        setSelectingUser(null);
      }
    }
  };

  // Enter may select an exact username from the server result, never raw input.
  const openPrivateChat = () => {
    if (!searching || searchLoading || searchError || selectingUser) return;
    const exact = filteredUsers.find(
      (user) => user.username.toLowerCase() === keyword.toLowerCase(),
    );
    if (exact) void openPrivateChatForUser(exact);
  };

  const updateSearch = (value: string) => {
    cancelSelection();
    setSelectionError(null);
    if (value.trim() !== keyword) setSearchResult(null);
    setSearch(value);
  };

  const handleSend = () => {
    if (selectingUser || !chat.send(draft)) return;

    // Hiệu ứng nút gửi khi publish thành công; tin nhắn vẫn chờ server trả về.
    setSendMotion((value) => value + 1);
    setDrafts((previous) => ({ ...previous, [currentKey]: "" }));
  };

  const confirmDelete = async () => {
    if (!deleteTarget || deleteBusy.current) return;
    const target = deleteTarget;
    deleteBusy.current = true;
    setDeleting(true);
    setDeleteError(null);
    try {
      if (target.type === "PUBLIC") {
        await chat.clearPublicConversation();
        scrollPositions.current.delete("PUBLIC");
      } else {
        const name = target.user.username;
        const key = getChatKey({ type: "PRIVATE", username: name });
        await chat.deletePrivateConversation(name);
        scrollPositions.current.delete(key);
        setSelectedContacts((previous) => {
          const next = { ...previous };
          delete next[name];
          return next;
        });
        setDrafts((previous) => {
          const next = { ...previous };
          delete next[key];
          return next;
        });
        setSearch("");
      }
      setDeleteTarget(null);
    } catch (error) {
      setDeleteError(
        error instanceof Error
          ? error.message
          : "Không thể xóa cuộc trò chuyện",
      );
    } finally {
      deleteBusy.current = false;
      setDeleting(false);
    }
  };

  const closeChat = () => {
    if (deleteBusy.current) return;
    cancelSelection();
    setSelectionError(null);
    rememberScroll();
    setDeleteTarget(null);
    setSendMotion(0);
    chat.setOpen(false);
  };

  const conversationName =
    chat.target.type === "PUBLIC"
      ? "Chat chung"
      : contacts.get(chat.target.username)?.fullName || chat.target.username;

  const renderConversation = (target: ChatTarget, label: string) => {
    const key = getChatKey(target);
    const active = currentKey === key;
    const unread = chat.threads[key]?.unread ?? 0;

    const canDelete =
      target.type === "PRIVATE" && conversationUsernames.has(target.username);

    return (
      <div
        key={key}
        className={`group flex items-center rounded-md transition-colors ${
          active
            ? "bg-gray-200 text-gray-900"
            : "text-gray-600 hover:bg-gray-100"
        }`}
      >
        <button
          type="button"
          title={label}
          aria-current={active ? "true" : undefined}
          disabled={
            target.type === "PRIVATE" && selectingUser === target.username
          }
          onClick={() => {
            if (target.type === "PUBLIC") selectChat(target);
            else {
              const contact = filteredUsers.find(
                (user) => user.username === target.username,
              );
              if (contact) void openPrivateChatForUser(contact);
            }
          }}
          className={`flex min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-2 text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-400 ${active ? "font-semibold" : ""}`}
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-600">
            {target.type === "PUBLIC" ? (
              <Users size={15} />
            ) : (
              <UserRound size={15} />
            )}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate">{label}</span>
            {searching &&
              target.type === "PRIVATE" &&
              label !== target.username && (
                <span className="block truncate text-[10px] font-normal text-gray-500">
                  {target.username}
                </span>
              )}
          </span>
          {target.type === "PRIVATE" && selectingUser === target.username && (
            <Loader2 size={13} className="shrink-0 motion-safe:animate-spin" />
          )}
          <UnreadBadge count={unread} />
        </button>
        {canDelete && target.type === "PRIVATE" && (
          <button
            type="button"
            title={`Xóa cuộc trò chuyện với ${label}`}
            aria-label={`Xóa cuộc trò chuyện với ${label}`}
            onClick={() => {
              setDeleteError(null);
              setDeleteTarget({
                type: "PRIVATE",
                user: { username: target.username, fullName: label },
              });
            }}
            className="mr-1 flex h-7 w-7 shrink-0 items-center justify-center rounded text-gray-400 transition-colors hover:bg-gray-300/60 hover:text-gray-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-400"
          >
            <Trash2 size={14} strokeWidth={1.7} />
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="fixed bottom-12 right-3 z-[1000] flex flex-col items-end font-sans sm:right-4">
      {chat.open ? (
        <section
          aria-label="Cửa sổ tin nhắn"
          className="chat-widget-window relative flex h-[460px] max-h-[calc(100vh-4rem)] w-[620px] max-w-[calc(100vw-1.5rem)] origin-bottom-right flex-col overflow-hidden rounded-lg border border-gray-200 bg-white shadow-xl sm:max-w-[calc(100vw-2rem)]"
        >
          <header className="flex h-11 shrink-0 items-center justify-between border-b border-gray-200 bg-white px-3">
            <div className="flex min-w-0 items-center gap-2 text-gray-800">
              <MessageCircle size={19} strokeWidth={1.8} />
              <span className="text-sm font-semibold">Tin nhắn</span>
              <span
                className="ml-1 flex items-center gap-1.5 text-[11px] text-gray-500"
                role="status"
              >
                <span
                  className={`h-1.5 w-1.5 shrink-0 rounded-full ${chat.connected ? "bg-green-600" : "bg-gray-400"}`}
                />
                <span className="hidden sm:inline">
                  {chat.connected ? "Đã kết nối" : "Đang kết nối lại..."}
                </span>
                <span className="sr-only sm:hidden">
                  {chat.connected ? "Đã kết nối" : "Đang kết nối lại"}
                </span>
              </span>
              <UnreadBadge count={chat.unreadCount} pulse />
            </div>
            <button
              type="button"
              title="Thu gọn"
              aria-label="Thu gọn cửa sổ chat"
              onClick={closeChat}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-400"
            >
              <Minus size={19} />
            </button>
          </header>

          <div className="flex min-h-0 flex-1">
            <aside
              aria-label="Danh sách cuộc trò chuyện"
              className="flex w-[40%] min-w-0 max-w-[190px] shrink-0 flex-col border-r border-gray-200 bg-gray-50/70 sm:w-48"
            >
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  openPrivateChat();
                }}
                className="flex gap-1.5 border-b border-gray-200 p-2"
              >
                <div className="flex min-w-0 flex-1 items-center gap-1.5 rounded-md border border-gray-200 bg-white px-2 focus-within:border-gray-400">
                  <Search size={13} className="shrink-0 text-gray-400" />
                  <input
                    value={search}
                    onChange={(event) => updateSearch(event.target.value)}
                    maxLength={100}
                    placeholder="Tìm người dùng..."
                    aria-label="Tìm người dùng"
                    className="h-8 w-full min-w-0 bg-transparent text-xs text-gray-800 outline-none placeholder:text-gray-400"
                  />
                </div>
                {search && (
                  <button
                    type="button"
                    title="Xóa từ khóa"
                    aria-label="Xóa từ khóa"
                    onClick={() => updateSearch("")}
                    className="flex h-[34px] w-8 shrink-0 items-center justify-center rounded-md text-gray-500 hover:bg-gray-100"
                  >
                    <X size={15} />
                  </button>
                )}
              </form>

              <div className="min-h-0 flex-1 space-y-1 overflow-y-auto p-2">
                {renderConversation(PUBLIC_CHAT, "Chat chung")}
                <div className="px-2 pb-1 pt-3 text-[10px] font-semibold uppercase tracking-wide text-gray-500">
                  {searching ? "Kết quả tìm kiếm" : "Tin nhắn riêng"}
                </div>
                {filteredUsers.map((user) =>
                  renderConversation(
                    { type: "PRIVATE", username: user.username },
                    user.fullName || user.username,
                  ),
                )}
                {searchLoading && (
                  <div
                    className="flex items-center gap-2 px-2 py-2 text-xs text-gray-400"
                    role="status"
                  >
                    <Loader2
                      size={13}
                      className="shrink-0 motion-safe:animate-spin"
                    />
                    Đang tìm người dùng...
                  </div>
                )}
                {searchError && (
                  <div className="px-2 py-2 text-xs text-gray-500" role="alert">
                    <p>{searchError}</p>
                    <button
                      type="button"
                      onClick={() => {
                        setSearchResult(null);
                        setSearchRetry((value) => value + 1);
                      }}
                      className="mt-1 font-medium text-gray-800 underline underline-offset-2"
                    >
                      Thử lại
                    </button>
                  </div>
                )}
                {searching &&
                  !searchLoading &&
                  !searchError &&
                  filteredUsers.length === 0 && (
                    <p
                      className="px-2 py-2 text-xs text-gray-500"
                      role="status"
                    >
                      Không tìm thấy người dùng.
                    </p>
                  )}
                {selectionError && (
                  <p
                    className="break-words px-2 py-2 text-xs text-red-600"
                    role="alert"
                  >
                    {selectionError}
                  </p>
                )}
                {!searching && chat.contactsLoading && (
                  <div
                    className="flex items-center gap-2 px-2 py-2 text-xs text-gray-400"
                    role="status"
                  >
                    <Loader2
                      size={13}
                      className="shrink-0 motion-safe:animate-spin"
                    />
                    <span>Đang tải liên hệ...</span>
                  </div>
                )}
                {!searching && chat.contactsError && (
                  <div className="px-2 py-2 text-xs text-gray-500" role="alert">
                    <p>{chat.contactsError}</p>
                    <button
                      type="button"
                      onClick={chat.reloadContacts}
                      className="mt-1 font-medium text-gray-800 underline underline-offset-2"
                    >
                      Thử lại
                    </button>
                  </div>
                )}
                {!searching &&
                  filteredUsers.length === 0 &&
                  !chat.contactsLoading &&
                  !chat.contactsError && (
                    <p className="px-2 py-2 text-xs leading-relaxed text-gray-400">
                      Tìm username hoặc họ tên để bắt đầu trò chuyện.
                    </p>
                  )}
              </div>
            </aside>

            <main className="flex min-w-0 flex-1 flex-col bg-white">
              <div className="flex h-11 shrink-0 items-center gap-2 border-b border-gray-200 px-3 text-gray-700">
                {chat.target.type === "PUBLIC" ? (
                  <Users size={16} />
                ) : (
                  <UserRound size={16} />
                )}
                <span className="min-w-0 flex-1 truncate text-sm font-semibold text-gray-800">
                  {conversationName}
                </span>
                {chat.target.type === "PUBLIC" && chat.canClearPublic && (
                  <button
                    type="button"
                    title="Xóa toàn bộ tin nhắn chung"
                    aria-label="Xóa toàn bộ tin nhắn chung"
                    disabled={deleting}
                    onClick={() => {
                      setDeleteError(null);
                      setDeleteTarget({ type: "PUBLIC" });
                    }}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-400 disabled:opacity-40"
                  >
                    <Trash2 size={16} strokeWidth={1.8} />
                  </button>
                )}
              </div>
              {chat.target.type === "PUBLIC" && chat.publicStateError && (
                <div
                  role="status"
                  className="flex shrink-0 items-center justify-between gap-2 border-b border-gray-100 px-3 py-1.5 text-[11px] text-gray-500"
                >
                  <span>{chat.publicStateError}</span>
                  <button
                    type="button"
                    onClick={chat.reloadPublicState}
                    className="shrink-0 underline underline-offset-2"
                  >
                    Thử lại
                  </button>
                </div>
              )}

              <div
                ref={scrollRef}
                onScroll={rememberScroll}
                className="relative min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-4 sm:px-4 [overflow-anchor:none]"
              >
                {hasMore && (
                  <button
                    type="button"
                    onClick={handleLoadMore}
                    disabled={loading}
                    className="mx-auto block rounded-md px-2 py-1 text-xs text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-800 disabled:opacity-50"
                  >
                    {chat.target.type === "PUBLIC"
                      ? `Xem thêm ${PUBLIC_CHAT_PAGE_SIZE} tin nhắn`
                      : "Xem tin nhắn cũ hơn"}
                  </button>
                )}

                {loading && (
                  <div
                    className="flex justify-center py-2"
                    role="status"
                    aria-label="Đang tải tin nhắn"
                  >
                    <Loader2
                      size={17}
                      className="text-gray-400 motion-safe:animate-spin"
                    />
                  </div>
                )}

                {chat.thread.error && (
                  <div className="rounded-md bg-gray-50 p-2 text-center text-xs text-gray-500">
                    <p>{chat.thread.error}</p>
                    <button
                      type="button"
                      onClick={() => void chat.reload()}
                      className="mt-1 font-medium text-gray-800 underline underline-offset-2"
                    >
                      Thử lại
                    </button>
                  </div>
                )}

                {!loading && !chat.thread.error && messages.length === 0 && (
                  <div className="flex h-full min-h-[100px] flex-col items-center justify-center gap-2 text-center text-gray-400">
                    <MessageCircle size={28} strokeWidth={1.4} />
                    <p className="text-xs">Chưa có tin nhắn nào.</p>
                  </div>
                )}

                {messages.map((message) => {
                  const isMine = message.senderUsername === username;

                  return (
                    <div
                      key={message.id}
                      data-chat-message-id={message.id}
                      data-mine={isMine ? "true" : "false"}
                      onAnimationEnd={(event) => {
                        if (
                          event.target === event.currentTarget &&
                          event.animationName === "chat-widget-message-enter"
                        ) {
                          event.currentTarget.classList.remove(
                            "chat-widget-message-in",
                          );
                        }
                      }}
                      className={`flex flex-col ${isMine ? "items-end" : "items-start"}`}
                    >
                      {!isMine &&
                        (chat.target.type === "PUBLIC" ? (
                          <button
                            type="button"
                            onClick={() =>
                              void openPrivateChatForUser({
                                username: message.senderUsername,
                                fullName: message.senderFullName,
                              })
                            }
                            disabled={selectingUser === message.senderUsername}
                            title={`Nhắn tin riêng với ${message.senderFullName || message.senderUsername}`}
                            aria-label={`Nhắn tin riêng với ${message.senderFullName || message.senderUsername}`}
                            className="mb-1 flex max-w-full items-center gap-1 rounded px-1 text-left text-[11px] font-medium text-gray-500 transition-colors hover:text-gray-900 hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-gray-400"
                          >
                            <span className="min-w-0 truncate">
                              {message.senderFullName || message.senderUsername}
                            </span>
                            <MessageCircle size={12} className="shrink-0" />
                          </button>
                        ) : (
                          <span className="mb-1 max-w-full truncate px-1 text-[11px] font-medium text-gray-500">
                            {message.senderFullName || message.senderUsername}
                          </span>
                        ))}
                      <div
                        className={`max-w-[85%] whitespace-pre-wrap break-words rounded-xl px-3 py-2 text-sm leading-relaxed ${isMine ? "rounded-br-sm bg-gray-800 text-white" : "rounded-bl-sm bg-gray-100 text-gray-800"}`}
                      >
                        {message.content}
                      </div>
                      <span className="mt-1 px-1 text-[10px] tabular-nums text-gray-400">
                        {formatTime(message.createdAt)}
                      </span>
                    </div>
                  );
                })}
              </div>

              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  handleSend();
                }}
                className="shrink-0 border-t border-gray-200 bg-white p-3"
              >
                {chat.error && (
                  <div
                    role="alert"
                    className="mb-2 flex items-start justify-between gap-2 text-xs text-red-600"
                  >
                    <span>{chat.error}</span>
                    <button
                      type="button"
                      aria-label="Đóng thông báo lỗi"
                      onClick={chat.clearError}
                      className="shrink-0 rounded p-0.5 hover:bg-gray-100"
                    >
                      <X size={14} />
                    </button>
                  </div>
                )}

                <div className="flex items-end gap-2">
                  <textarea
                    ref={textareaRef}
                    value={draft}
                    rows={2}
                    maxLength={2000}
                    aria-label="Nội dung tin nhắn"
                    placeholder="Nhập tin nhắn..."
                    onChange={(event) =>
                      setDrafts((previous) => ({
                        ...previous,
                        [currentKey]: event.target.value,
                      }))
                    }
                    onKeyDown={(event) => {
                      if (
                        event.key === "Enter" &&
                        !event.shiftKey &&
                        !event.nativeEvent.isComposing
                      ) {
                        event.preventDefault();
                        handleSend();
                      }
                    }}
                    className="min-w-0 flex-1 resize-none rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm leading-relaxed text-gray-800 outline-none transition-colors placeholder:text-gray-400 focus:border-gray-400 focus:bg-white"
                  />
                  <button
                    type="submit"
                    title="Gửi tin nhắn"
                    aria-label="Gửi tin nhắn"
                    disabled={
                      !chat.connected || !draft.trim() || Boolean(selectingUser)
                    }
                    className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-gray-800 text-white transition-colors hover:bg-gray-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-400 motion-safe:transition-transform motion-safe:active:scale-90 disabled:cursor-not-allowed disabled:bg-gray-200 disabled:text-gray-400"
                  >
                    <span
                      key={sendMotion}
                      className={
                        sendMotion > 0
                          ? "chat-widget-send-motion inline-flex"
                          : "inline-flex"
                      }
                      onAnimationEnd={(event) => {
                        if (
                          event.target === event.currentTarget &&
                          event.animationName === "chat-widget-send"
                        ) {
                          setSendMotion(0);
                        }
                      }}
                    >
                      <Send size={17} strokeWidth={1.8} />
                    </span>
                  </button>
                </div>
                <p className="mt-1.5 text-[10px] text-gray-400">
                  Enter để gửi · Shift + Enter để xuống dòng
                </p>
              </form>
            </main>
          </div>

          {deleteTarget && (
            <div className="absolute inset-0 z-20 flex items-center justify-center bg-gray-900/25 p-4">
              <div
                role="alertdialog"
                aria-modal="true"
                aria-labelledby="chat-delete-title"
                aria-describedby="chat-delete-description"
                onKeyDown={(event) => {
                  if (event.key === "Escape" && !deleting) {
                    event.stopPropagation();
                    setDeleteTarget(null);
                  }
                  if (event.key === "Tab") {
                    const buttons = Array.from(
                      event.currentTarget.querySelectorAll<HTMLButtonElement>(
                        "button:not(:disabled)",
                      ),
                    );
                    if (!buttons.length) {
                      event.preventDefault();
                      return;
                    }
                    const first = buttons[0];
                    const last = buttons[buttons.length - 1];
                    if (event.shiftKey && document.activeElement === first) {
                      event.preventDefault();
                      last.focus();
                    } else if (
                      !event.shiftKey &&
                      document.activeElement === last
                    ) {
                      event.preventDefault();
                      first.focus();
                    }
                  }
                }}
                className="chat-widget-window w-full max-w-[340px] rounded-lg border border-gray-200 bg-white p-4 shadow-lg"
              >
                <div className="mb-2 flex items-center gap-2 text-gray-800">
                  <Trash2 size={17} />
                  <h3 id="chat-delete-title" className="text-sm font-semibold">
                    {deleteTarget.type === "PUBLIC"
                      ? "Xóa toàn bộ Chat chung?"
                      : "Xóa cuộc trò chuyện?"}
                  </h3>
                </div>
                <p
                  id="chat-delete-description"
                  className="break-words text-xs leading-relaxed text-gray-600"
                >
                  {deleteTarget.type === "PUBLIC" ? (
                    <>
                      Tất cả tin nhắn chung hiện có sẽ bị xóa vĩnh viễn khỏi hệ
                      thống và biến mất đối với mọi người dùng. Tin nhắn riêng
                      không bị ảnh hưởng. Không thể hoàn tác thao tác này.
                    </>
                  ) : (
                    <>
                      Lịch sử trò chuyện với{" "}
                      <strong>
                        {deleteTarget.user.fullName ||
                          deleteTarget.user.username}
                      </strong>{" "}
                      sẽ bị xóa khỏi tài khoản của bạn. Người bên kia vẫn giữ
                      được tin nhắn.
                    </>
                  )}
                </p>
                {deleteError && (
                  <p role="alert" className="mt-2 text-xs text-red-600">
                    {deleteError}
                  </p>
                )}
                <div className="mt-4 flex justify-end gap-2">
                  <button
                    type="button"
                    autoFocus
                    disabled={deleting}
                    onClick={() => setDeleteTarget(null)}
                    className="rounded-md border border-gray-200 px-3 py-2 text-xs font-medium text-gray-700 hover:bg-gray-100 disabled:opacity-50"
                  >
                    Hủy
                  </button>
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={() => void confirmDelete()}
                    className="flex items-center gap-1.5 rounded-md bg-gray-800 px-3 py-2 text-xs font-medium text-white hover:bg-gray-700 disabled:opacity-50"
                  >
                    {deleting && (
                      <Loader2 size={13} className="motion-safe:animate-spin" />
                    )}
                    {deleting
                      ? "Đang xóa..."
                      : deleteTarget.type === "PUBLIC"
                        ? "Xóa tất cả"
                        : "Xóa cuộc trò chuyện"}
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>
      ) : (
        <button
          type="button"
          title="Mở tin nhắn"
          aria-label="Mở cửa sổ chat"
          aria-expanded={false}
          onClick={() => chat.setOpen(true)}
          className="flex h-10 min-w-[146px] items-center justify-between gap-3 rounded-md border border-gray-200 bg-white px-3 text-gray-700 shadow-md transition-colors hover:border-gray-300 hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-400 motion-safe:transition-transform motion-safe:active:scale-95"
        >
          <span className="flex items-center gap-2">
            <MessageCircle size={18} strokeWidth={1.8} />
            <span className="text-sm font-semibold">Chat</span>
          </span>
          <span className="flex items-center gap-2">
            <UnreadBadge count={chat.unreadCount} pulse />
            <ChevronUp size={15} className="text-gray-400" />
          </span>
        </button>
      )}
    </div>
  );
}
