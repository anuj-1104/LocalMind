import type { SourceItem, ConfidenceInfo } from './events';

/** Local persistence entities mirroring the Android Room schema. */

export interface UserEntity {
  id: number;
  name: string;
  email: string;
  avatarPath?: string | null;
  createdAt: number;
}

export interface ConversationEntity {
  id: number;
  userId: number;
  title: string;
  lastMessage: string;
  timestamp: number;
  workspaceId?: string | null;
  sessionId?: string | null;
}

export interface ChatMessageEntity {
  id: number;
  conversationId: number;
  userId: number;
  message: string;
  isUser: boolean;
  timestamp: number;
  isLoading: boolean;
  sources?: SourceItem[];
  confidence?: ConfidenceInfo;
}

export interface FileEntity {
  id: number;
  userId: number;
  fileName: string;
  filePath: string;
  size: number;
  uploadTimestamp: number;
  status: 'UPLOADED' | 'UPLOADING' | 'PROCESSING' | 'ANALYZED' | 'FAILED' | 'SAVED_OFFLINE';
  progress: number;
  backendId?: string | null;
}

export interface DocumentChunkEntity {
  id: number;
  fileId: number;
  userId: number;
  chunkIndex: number;
  content: string;
  pageNumber: number;
}

export interface TaskEntity {
  localId: number;
  taskId?: string | null;
  userId: number;
  title: string;
  description: string;
  priority: string;
  status: string;
  dueDate: string;
  aiRecommendation?: string;
  timestamp: number;
}

export interface NotificationEntity {
  id: number;
  userId: number;
  title: string;
  message: string;
  type: 'INFO' | 'ALERT' | 'SUCCESS' | 'ERROR';
  isRead: boolean;
  timestamp: number;
}
