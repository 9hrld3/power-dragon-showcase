"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { Messages } from "./messages";

/** Texts used by client components. */
export type ClientMessages = Pick<Messages, "lang" | "pieces" | "viewer">;

const MessagesContext = createContext<ClientMessages | null>(null);

export function MessagesProvider({ messages, children }: { messages: ClientMessages; children: ReactNode }) {
  return <MessagesContext value={messages}>{children}</MessagesContext>;
}

export function useMessages(): ClientMessages {
  const messages = useContext(MessagesContext);
  if (!messages) throw new Error("useMessages needs a MessagesProvider");
  return messages;
}
