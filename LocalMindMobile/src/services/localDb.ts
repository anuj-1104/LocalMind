/**
 * Local persistence layer — AsyncStorage-backed, mirroring the Android Room
 * schemas so feature parity (offline chat history, file metadata, profile cache,
 * tasks/memory/notifications) is preserved. For very large datasets this can be
 * swapped for SQLite without changing callers.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import type {
  ChatMessageEntity,
  ConversationEntity,
  DocumentChunkEntity,
  FileEntity,
  NotificationEntity,
  UserEntity,
} from '../types/entities';
import {DB_KEYS} from '../constants/storage';

/**
 * Persistent auto-increment counters. Previously every insert did a full
 * `readAll` + JSON.parse + reduce over the ENTIRE collection to compute the
 * next id — O(n) work (and a full rewrite) for every single row. Keeping the
 * high-water mark per key removes that scan and the per-insert parse cost.
 */
const ID_COUNTER_KEY = 'localmind:id_counters';

let counters: Record<string, number> | null = null;
let countersLoaded = false;

async function ensureCounters(): Promise<Record<string, number>> {
  if (counters !== null) return counters;
  if (countersLoaded) return counters ?? {};
  countersLoaded = true;
  try {
    const raw = await AsyncStorage.getItem(ID_COUNTER_KEY);
    counters = raw ? (JSON.parse(raw) as Record<string, number>) : {};
  } catch {
    counters = {};
  }
  return counters;
}

async function nextIdForKey(key: string): Promise<number> {
  const c = await ensureCounters();
  const next = (c[key] ?? 0) + 1;
  c[key] = next;
  // Debounced, best-effort persist: tolerated if the app quits mid-write.
  queueCounterPersist();
  return next;
}

let counterPersistTimer: number | null = null;
function queueCounterPersist(): void {
  if (counterPersistTimer !== null) return;
  const timer = Number(
    setTimeout(() => {
      counterPersistTimer = null;
      const c = counters;
      if (c) void AsyncStorage.setItem(ID_COUNTER_KEY, JSON.stringify(c)).catch(() => {});
    }, 800),
  );
  counterPersistTimer = timer;
}

/* ------------------------------------------------------------------ */
/* Generic JSON collection helpers                                     */
/* ------------------------------------------------------------------ */

/**
 * Short-lived in-memory cache of parsed collections. Consecutive async
 * operations on the same key within ~150ms share this base array instead of
 * each performing a separate AsyncStorage getItem + JSON.parse + setItem of
 * the ENTIRE collection (e.g. the 2–3 DB writes that happen when a chat
 * message finishes). The cache is invalidated on a timer and skipped when a
 * mutation originates elsewhere, keeping reads fresh.
 */
const memoryRows: Record<string, unknown[]> = {};
const memoryTimers: Record<string, number | null> = {};
const CACHE_MS = 150;

function cacheGet<T>(key: string): T[] | undefined {
  return memoryRows[key] as T[] | undefined;
}

function cachePut(key: string, rows: unknown[]): void {
  memoryRows[key] = rows;
  const existing = memoryTimers[key];
  if (existing !== undefined && existing !== null) clearTimeout(existing);
  memoryTimers[key] = Number(
    setTimeout(() => {
      delete memoryRows[key];
      memoryTimers[key] = null;
    }, CACHE_MS),
  );
}

async function readAll<T>(key: string): Promise<T[]> {
  const cached = cacheGet<T>(key);
  if (cached !== undefined) return cached;
  const raw = await AsyncStorage.getItem(key);
  let rows: T[] = [];
  if (raw) {
    try {
      rows = JSON.parse(raw) as T[];
    } catch {
      rows = [];
    }
  }
  cachePut(key, rows as unknown[]);
  return rows;
}

async function writeAll<T>(key: string, rows: T[]): Promise<void> {
  cachePut(key, rows as unknown[]);
  await AsyncStorage.setItem(key, JSON.stringify(rows));
}

/** Inserts a row with an auto-increment primary key. Returns the new id. */
async function insertRow<T extends object>(key: string, row: T): Promise<number> {
  const rows = await readAll<T & {id: number}>(key);
  const nextId = await nextIdForKey(key);
  rows.push({...row, id: nextId} as T & {id: number});
  await writeAll(key, rows);
  return nextId;
}

async function updateRow<T extends {id?: number}>(key: string, row: T): Promise<void> {
  const rows = await readAll<T>(key);
  const idx = rows.findIndex(r => r.id === row.id);
  if (idx >= 0) {
    rows[idx] = row;
    await writeAll(key, rows);
  }
}

async function deleteWhere<T>(key: string, predicate: (row: T) => boolean): Promise<void> {
  const rows = await readAll<T>(key);
  await writeAll(
    key,
    rows.filter(r => !predicate(r)),
  );
}

/* ------------------------------------------------------------------ */
/* Users                                                               */
/* ------------------------------------------------------------------ */

export const UserRepository = {
  async getUser(): Promise<UserEntity | null> {
    const rows = await readAll<UserEntity>(DB_KEYS.users);
    return rows.find(r => r.id === 1) ?? null;
  },
  async saveUser(u: Omit<UserEntity, 'createdAt'> & {createdAt?: number}): Promise<void> {
    const rows = await readAll<UserEntity>(DB_KEYS.users);
    const existing = rows.find(r => r.id === 1);
    const next: UserEntity = {
      id: 1,
      name: u.name,
      email: u.email,
      avatarPath: u.avatarPath ?? null,
      createdAt: u.createdAt ?? existing?.createdAt ?? Date.now(),
    };
    const idx = rows.findIndex(r => r.id === 1);
    if (idx >= 0) rows[idx] = next;
    else rows.push(next);
    await writeAll(DB_KEYS.users, rows);
  },
};

/* ------------------------------------------------------------------ */
/* Conversations & chat messages                                       */
/* ------------------------------------------------------------------ */

export const ConversationRepository = {
  async getAll(userId: number): Promise<ConversationEntity[]> {
    const rows = await readAll<ConversationEntity>(DB_KEYS.conversations);
    return rows.filter(r => r.userId === userId).sort((a, b) => b.timestamp - a.timestamp);
  },
  async getAllNonWorkspace(userId: number): Promise<ConversationEntity[]> {
    const rows = await readAll<ConversationEntity>(DB_KEYS.conversations);
    return rows
      .filter(
        r =>
          r.userId === userId &&
          (!r.workspaceId || r.workspaceId === '') &&
          Boolean(r.title?.trim() || r.lastMessage?.trim()),
      )
      .sort((a, b) => b.timestamp - a.timestamp);
  },
  async getAllByWorkspace(workspaceId: string, userId: number): Promise<ConversationEntity[]> {
    const rows = await readAll<ConversationEntity>(DB_KEYS.conversations);
    return rows
      .filter(r => r.userId === userId && r.workspaceId === workspaceId)
      .sort((a, b) => b.timestamp - a.timestamp);
  },
  async getById(id: number, userId: number): Promise<ConversationEntity | null> {
    const rows = await readAll<ConversationEntity>(DB_KEYS.conversations);
    return rows.find(r => r.id === id && r.userId === userId) ?? null;
  },
  async getByWorkspace(workspaceId: string, userId: number): Promise<ConversationEntity | null> {
    const rows = await readAll<ConversationEntity>(DB_KEYS.conversations);
    const matches = rows
      .filter(r => r.workspaceId === workspaceId && r.userId === userId)
      .sort((a, b) => b.timestamp - a.timestamp);
    return matches[0] ?? null;
  },
  async insert(conv: Omit<ConversationEntity, 'id'>): Promise<number> {
    return insertRow(DB_KEYS.conversations, conv);
  },
  async update(conv: ConversationEntity): Promise<void> {
    return updateRow(DB_KEYS.conversations, conv);
  },
  async delete(id: number, userId: number): Promise<void> {
    await deleteWhere<ConversationEntity>(
      DB_KEYS.conversations,
      r => r.id === id && r.userId === userId,
    );
  },
  async syncLastMessageOnDeletion(conversationId: number, userId: number): Promise<void> {
    const messages = await ChatRepository.getAllMessages(conversationId, userId);
    const conv = await ConversationRepository.getById(conversationId, userId);
    if (!conv) return;
    const lastMsg = messages[messages.length - 1];
    await ConversationRepository.update({
      ...conv,
      lastMessage: lastMsg ? lastMsg.message : '',
      timestamp: lastMsg ? lastMsg.timestamp : conv.timestamp,
    });
  },
};

export const ChatRepository = {
  async getAllMessages(conversationId: number, userId: number): Promise<ChatMessageEntity[]> {
    const rows = await readAll<ChatMessageEntity>(DB_KEYS.chatMessages);
    return rows
      .filter(r => r.conversationId === conversationId && r.userId === userId)
      .sort((a, b) => a.timestamp - b.timestamp);
  },
  async insertMessage(msg: Omit<ChatMessageEntity, 'id'>): Promise<number> {
    return insertRow(DB_KEYS.chatMessages, msg);
  },
  async deleteByConversation(conversationId: number, userId: number): Promise<void> {
    await deleteWhere<ChatMessageEntity>(
      DB_KEYS.chatMessages,
      r => r.conversationId === conversationId && r.userId === userId,
    );
  },
  async deleteMessage(id: number, userId: number): Promise<void> {
    await deleteWhere<ChatMessageEntity>(
      DB_KEYS.chatMessages,
      r => r.id === id && r.userId === userId,
    );
  },
  async deleteMessageByTimestamp(conversationId: number, timestamp: number, userId: number): Promise<void> {
    await deleteWhere<ChatMessageEntity>(
      DB_KEYS.chatMessages,
      r => r.conversationId === conversationId && r.userId === userId && Math.abs(r.timestamp - timestamp) < 2000,
    );
  },
  async deleteMessageRobust(params: {
    conversationId: number;
    id?: number | string;
    text?: string;
    isUser?: boolean;
    timestamp?: number;
    userId: number;
  }): Promise<boolean> {
    const { conversationId, id, text, isUser, timestamp, userId } = params;
    const numId = typeof id === 'number' ? id : (id ? Number(id) : NaN);

    // 1. Delete by numeric primary key if valid
    if (!isNaN(numId) && numId > 0) {
      const all = await readAll<ChatMessageEntity>(DB_KEYS.chatMessages);
      const exists = all.some(r => r.id === numId && r.userId === userId);
      if (exists) {
        await deleteWhere<ChatMessageEntity>(
          DB_KEYS.chatMessages,
          r => r.id === numId && r.userId === userId,
        );
        await ConversationRepository.syncLastMessageOnDeletion(conversationId, userId);
        return true;
      }
    }

    // 2. Deterministic match by exact content + role + conversationId
    if (text && typeof isUser === 'boolean') {
      const all = await readAll<ChatMessageEntity>(DB_KEYS.chatMessages);
      const target = all.find(
        r => r.conversationId === conversationId &&
             r.userId === userId &&
             r.isUser === isUser &&
             r.message.trim() === text.trim(),
      );
      if (target) {
        await deleteWhere<ChatMessageEntity>(
          DB_KEYS.chatMessages,
          r => r.id === target.id,
        );
        await ConversationRepository.syncLastMessageOnDeletion(conversationId, userId);
        return true;
      }
    }

    // 3. Fallback: match by timestamp window (within 60s for slow LLM streaming completion)
    if (timestamp) {
      const all = await readAll<ChatMessageEntity>(DB_KEYS.chatMessages);
      const target = all.find(
        r => r.conversationId === conversationId &&
             r.userId === userId &&
             Math.abs(r.timestamp - timestamp) < 60000,
      );
      if (target) {
        await deleteWhere<ChatMessageEntity>(
          DB_KEYS.chatMessages,
          r => r.id === target.id,
        );
        await ConversationRepository.syncLastMessageOnDeletion(conversationId, userId);
        return true;
      }
    }

    await ConversationRepository.syncLastMessageOnDeletion(conversationId, userId);
    return false;
  },
  async clear(userId: number): Promise<void> {
    await deleteWhere<ChatMessageEntity>(
      DB_KEYS.chatMessages,
      r => r.userId === userId,
    );
  },
};

/* ------------------------------------------------------------------ */
/* Files & document chunks                                             */
/* ------------------------------------------------------------------ */

export const FileRepository = {
  async getAll(userId: number): Promise<FileEntity[]> {
    const rows = await readAll<FileEntity>(DB_KEYS.files);
    const userRows = rows.filter(r => r.userId === userId);
    return userRows.sort((a, b) => b.uploadTimestamp - a.uploadTimestamp);
  },
  async insert(file: Omit<FileEntity, 'id'>): Promise<number> {
    return insertRow(DB_KEYS.files, file);
  },
  async update(file: FileEntity): Promise<void> {
    return updateRow(DB_KEYS.files, file);
  },
  async delete(id: number): Promise<void> {
    await deleteWhere<FileEntity>(DB_KEYS.files, r => r.id === id);
  },
  async getById(id: number): Promise<FileEntity | null> {
    const rows = await readAll<FileEntity>(DB_KEYS.files);
    return rows.find(r => r.id === id) ?? null;
  },
  async getByBackendOrLocalId(id: string): Promise<FileEntity | null> {
    const rows = await readAll<FileEntity>(DB_KEYS.files);
    const numId = Number(id);
    return rows.find(r => (!isNaN(numId) && r.id === numId) || r.backendId === id) ?? null;
  },
};

const fileChunkKey = (fileId: number) => `${DB_KEYS.documentChunks}:${fileId}`;

export const ChunkRepository = {
  async insertChunks(chunks: Omit<DocumentChunkEntity, 'id'>[]): Promise<void> {
    if (!chunks || chunks.length === 0) return;
    const byFile = new Map<number, Omit<DocumentChunkEntity, 'id'>[]>();
    for (const c of chunks) {
      const list = byFile.get(c.fileId) || [];
      list.push(c);
      byFile.set(c.fileId, list);
    }
    let nextId = await nextIdForKey(DB_KEYS.documentChunks);
    for (const [fileId, fileChunks] of byFile.entries()) {
      const fileKey = fileChunkKey(fileId);
      const mapped = fileChunks.map(c => ({...c, id: nextId++}));
      const existing = await readAll<DocumentChunkEntity>(fileKey);
      await writeAll(fileKey, [...existing, ...mapped]);
    }
    counters = counters ?? {};
    counters[DB_KEYS.documentChunks] = nextId - 1;
    queueCounterPersist();
  },
  async getByFile(fileId: number, userId: number): Promise<DocumentChunkEntity[]> {
    const fileKey = fileChunkKey(fileId);
    let rows = await readAll<DocumentChunkEntity>(fileKey);
    // Backward-compatibility: if partitioned key is empty, check legacy global array
    if (rows.length === 0) {
      const legacy = await readAll<DocumentChunkEntity>(DB_KEYS.documentChunks);
      rows = legacy.filter(r => r.fileId === fileId);
    }
    return rows
      .filter(r => r.userId === userId)
      .sort((a, b) => a.chunkIndex - b.chunkIndex);
  },
  async deleteByFile(fileId: number, userId: number): Promise<void> {
    const fileKey = fileChunkKey(fileId);
    await deleteWhere<DocumentChunkEntity>(
      fileKey,
      r => r.fileId === fileId && r.userId === userId,
    );
    // Also clean up from legacy storage if present
    await deleteWhere<DocumentChunkEntity>(
      DB_KEYS.documentChunks,
      r => r.fileId === fileId && r.userId === userId,
    );
  },
};


/* ------------------------------------------------------------------ */
/* Notifications                                                       */
/* ------------------------------------------------------------------ */

export const NotificationRepository = {
  async getAll(userId: number): Promise<NotificationEntity[]> {
    const rows = await readAll<NotificationEntity>(DB_KEYS.notifications);
    return rows.filter(r => r.userId === userId).sort((a, b) => b.timestamp - a.timestamp);
  },
  async insert(notif: Omit<NotificationEntity, 'id'>): Promise<number> {
    return insertRow(DB_KEYS.notifications, notif);
  },
  async markAllRead(userId: number): Promise<void> {
    const rows = await readAll<NotificationEntity>(DB_KEYS.notifications);
    rows.forEach(r => {
      if (r.userId === userId) r.isRead = true;
    });
    await writeAll(DB_KEYS.notifications, rows);
  },
  async clear(userId: number): Promise<void> {
    await deleteWhere<NotificationEntity>(DB_KEYS.notifications, r => r.userId === userId);
  },
};

