/**
 * Re-export ChatMessage as ChatBubble for 100% backward compatibility.
 * Implements ChatGPT-style conversation flow with cardless assistant messages
 * and modern markdown typography.
 */
import { ChatMessage, type ChatMessageProps } from './chat/ChatMessage';

export type ChatBubbleProps = ChatMessageProps;

export const ChatBubble = ChatMessage;
export default ChatBubble;
