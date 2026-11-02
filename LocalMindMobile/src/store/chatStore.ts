/**
 * Chat streaming state (per active conversation). Handles token accumulation,
 * throttled UI updates, stop/cancel, and cross-screen persistence.
 */
import { create } from 'zustand';
import { ChatState, type ChatMessage, type SourceItem } from '../types/events';

interface ChatStreamState {
  state: ChatState;
  messages: ChatMessage[];
  activeResponse: string;
  activeConversationId: number | null;
  activeSessionId: string | null;
  currentHandle: { cancel: () => void } | null;
  setState: (s: ChatState) => void;
  setActiveConversationId: (id: number | null) => void;
  setActiveSessionId: (id: string | null) => void;
  /** Replace the full message list (used on load). */
  setMessages: (msgs: ChatMessage[]) => void;
  appendMessage: (msg: ChatMessage) => void;
  updateLastAssistant: (text: string, isLoading: boolean) => void;
  setLastAssistantSources: (sources: SourceItem[]) => void;
  updateLastError: (message: string) => void;
  setHandle: (h: { cancel: () => void } | null) => void;
  setActiveResponse: (text: string) => void;
  reset: () => void;
}

let seq = 0;
const nextId = () => `m_${Date.now()}_${seq++}`;

export const useChatStore = create<ChatStreamState>(set => ({
  state: ChatState.IDLE,
  messages: [],
  activeResponse: '',
  activeConversationId: null,
  activeSessionId: null,
  currentHandle: null,

  setState: state => set({ state }),
  setActiveConversationId: activeConversationId => set({ activeConversationId }),
  setActiveSessionId: activeSessionId => set({ activeSessionId }),

  setMessages: messages => set({ messages, activeResponse: '' }),

  appendMessage: msg =>
    set(s => ({
      messages: [...s.messages, msg],
      state: msg.isUser ? ChatState.IDLE : s.state,
    })),

  updateLastAssistant: (text, isLoading) =>
    set(s => {
      const msgs = [...s.messages];
      const idx = msgs.length - 1;
      if (idx >= 0 && !msgs[idx].isUser) {
        msgs[idx] = { ...msgs[idx], message: text, isLoading };
      }
      return { messages: msgs, activeResponse: text };
    }),

  setLastAssistantSources: (sources: SourceItem[]) =>
    set(s => {
      const msgs = [...s.messages];
      const idx = msgs.length - 1;
      if (idx >= 0 && !msgs[idx].isUser) {
        msgs[idx] = { ...msgs[idx], sources };
      }
      return { messages: msgs };
    }),

  updateLastError: message =>
    set(s => {
      const msgs = [...s.messages];
      const idx = msgs.length - 1;
      if (idx >= 0 && !msgs[idx].isUser) {
        msgs[idx] = { ...msgs[idx], message, isLoading: false, isError: true };
      }
      return { messages: msgs, activeResponse: message };
    }),

  setHandle: currentHandle => set({ currentHandle }),
  setActiveResponse: activeResponse => set({ activeResponse }),

  reset: () =>
    set({
      state: ChatState.IDLE,
      messages: [],
      activeResponse: '',
      activeConversationId: null,
      activeSessionId: null,
      currentHandle: null,
    }),
}));

export { nextId };
