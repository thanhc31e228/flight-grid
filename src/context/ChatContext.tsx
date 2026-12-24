import { createContext, useContext, type ReactNode } from "react";

import { useChat } from "../hooks/useChat";

type ChatContextValue = ReturnType<typeof useChat>;

const ChatContext = createContext<ChatContextValue | null>(null);

type Props = {
  children: ReactNode;
  baseUrl: string;
  username: string;
};

export default function ChatProvider({ children, baseUrl, username }: Props) {
  const chat = useChat(baseUrl, username);

  return <ChatContext.Provider value={chat}>{children}</ChatContext.Provider>;
}

export function useChatContext() {
  const context = useContext(ChatContext);

  if (!context) {
    throw new Error("useChatContext must be used within ChatProvider");
  }

  return context;
}
