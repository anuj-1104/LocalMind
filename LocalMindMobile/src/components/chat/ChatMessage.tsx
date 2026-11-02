import React from 'react';
import { UserMessage } from './UserMessage';
import { AssistantMessage } from './AssistantMessage';
import type { ChatMessage as ChatMessageType } from '../../types/events';

export interface ChatMessageProps {
  message: ChatMessageType;
  onRetry?: () => void;
  onDelete?: () => void;
  userName?: string;
  onLongPress?: (message: ChatMessageType) => void;
}

const ChatMessageComponent: React.FC<ChatMessageProps> = ({
  message,
  onRetry,
  onDelete,
  onLongPress,
}) => {
  if (message.isUser) {
    return <UserMessage message={message} onLongPress={onLongPress} />;
  }

  return (
    <AssistantMessage
      message={message}
      onRetry={onRetry}
      onDelete={onDelete}
      onLongPress={onLongPress}
    />
  );
};

export const ChatMessage = React.memo(ChatMessageComponent, (prev, next) => {
  return (
    prev.message.id === next.message.id &&
    prev.message.message === next.message.message &&
    prev.message.isLoading === next.message.isLoading &&
    prev.message.isError === next.message.isError &&
    (prev.message.sources?.length ?? 0) === (next.message.sources?.length ?? 0) &&
    prev.message.confidence?.score === next.message.confidence?.score &&
    prev.userName === next.userName
  );
});
