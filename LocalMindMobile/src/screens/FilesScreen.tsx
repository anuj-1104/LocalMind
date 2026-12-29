/**
 * Files / Documents Screen — Clean Modern File Manager UI with right-side 3-dots (⋮) action sheet.
 * Actions: Ask AI (Q&A), View File, Read Summary, Download, Delete.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { useQueryClient } from '@tanstack/react-query';
import { Screen } from '../components/Screen';
import { AppText } from '../components/AppText';
import { Icon } from '../components/Icon';
import { ConfirmDialog } from '../components/Misc';
import { EmptyState } from '../components/States';
import { DocumentListSkeleton } from '../components/Loader';
import { hapticFeedback } from '../services/hapticService';
import { DocumentApi } from '../api';
import { queryKeys } from '../constants/queryKeys';
import { toUserFacingError } from '../api/client';
import { useAppNavigation } from '../hooks/useAppNavigation';
import { useTheme } from '../theme/useTheme';
import { radius, spacing } from '../theme/spacing';
import { DEFAULT_USER_ID } from '../constants/storage';
import { FileRepository } from '../services/localDb';
import { pickDocuments, copyToUploads, deleteLocalFile, indexFileLocally } from '../services/fileService';
import { isTextFileType } from '../services/documentParser';
import { isNetworkError } from '../api/client';
import { useNetwork } from '../context/Providers';
import { showLocalNotification } from '../services/notificationService';
import { formatBytes, formatRelativeTime } from '../utils/format';
import { getFileTypeInfo } from '../utils/fileIcons';
import { StatusChip, docStateFromStatus, ActionSheet } from '../components/Premium';
import * as UI from '../components/ui';
import { useSettingsStore } from '../store/settingsStore';
import type { FileEntity } from '../types/entities';
import type { DocumentInfo } from '../types/api';

export interface UnifiedDocument {
  id: string;
  backendId?: string | null;
  fileName: string;
  fileType: string;
  size: number;
  uploadTimestamp: number;
  status: 'UPLOADING' | 'PROCESSING' | 'ANALYZED' | 'FAILED' | string;
  progress?: number;
  totalPages?: number;
  totalChunks?: number;
  summary?: string;
  localPath?: string;
}

export const FilesScreen: React.FC = () => {
  const theme = useTheme();
  const appNav = useAppNavigation();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const { width: windowWidth } = useWindowDimensions();
  const isCompact = windowWidth < 360;
  const useNewDesign = useSettingsStore(s => s.useNewDesign);
  const [documents, setDocuments] = useState<UnifiedDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [_error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const { isConnected } = useNetwork();
  const reconnectedRef = useRef(false);
  const [activeFilter, setActiveFilter] = useState<'ALL' | 'PDF' | 'DOCX' | 'TXT'>('ALL');
  const [activeMenuDoc, setActiveMenuDoc] = useState<UnifiedDocument | null>(null);
  const [pendingDelete, setPendingDelete] = useState<UnifiedDocument | null>(null);
  const [_downloadingId, setDownloadingId] = useState<string | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const activePollsRef = useRef<Set<ReturnType<typeof setInterval>>>(new Set());
  const isMountedRef = useRef(true);

  const syncDocuments = useCallback(async () => {
    try {
      // 1. Load local documents
      const localRows = (await FileRepository.getAll(DEFAULT_USER_ID)) || [];
      if (!isMountedRef.current) return;
      const localMap = new Map<string, FileEntity>();
      const localByName = new Map<string, FileEntity>();
      localRows.forEach(r => {
        if (r.backendId) localMap.set(r.backendId, r);
        if (r.fileName) localByName.set(r.fileName.toLowerCase(), r);
      });

      // 2. Fetch server documents
      let remoteDocs: DocumentInfo[] = [];
      try {
        remoteDocs = (await DocumentApi.getAll()) || [];
      } catch {
        remoteDocs = [];
      }

      // 3. Match server documents with local files and auto-heal
      for (const r of remoteDocs) {
        const bId = r.document_id || r.id;
        const filename = (r.original_filename || '').toLowerCase();
        const matchedLocal = (bId ? localMap.get(bId) : null) || (filename ? localByName.get(filename) : null);

        if (matchedLocal) {
          const serverStatus = (r.status || '').toLowerCase();
          const serverReady = serverStatus === 'ready' || serverStatus === 'analyzed' || serverStatus === 'completed' || serverStatus === 'indexed';
          const needsFix =
            serverReady ||
            matchedLocal.status === 'FAILED' ||
            matchedLocal.status === 'UPLOADING' ||
            matchedLocal.status === 'PROCESSING' ||
            !matchedLocal.backendId;

          if (needsFix) {
            const nextStatus = serverReady ? 'ANALYZED' : (matchedLocal.status === 'UPLOADING' ? 'PROCESSING' : matchedLocal.status);
            await FileRepository.update({
              ...matchedLocal,
              status: nextStatus,
              progress: 100,
              backendId: bId || matchedLocal.backendId,
            });
            matchedLocal.status = nextStatus;
            matchedLocal.backendId = bId || matchedLocal.backendId;
          }
          if (bId) localMap.set(bId, matchedLocal);
        } else if (bId) {
          const insertedId = await FileRepository.insert({
            userId: DEFAULT_USER_ID,
            fileName: r.original_filename || `document_${bId}.pdf`,
            filePath: '',
            size: (r as any).file_size_bytes || (r as any).size || 1024 * 1024,
            uploadTimestamp: r.created_at ? new Date(r.created_at).getTime() : Date.now(),
            status: (r.status?.toUpperCase() as any) || 'ANALYZED',
            progress: 100,
            backendId: bId,
          });
          localMap.set(bId, {
            id: insertedId,
            userId: DEFAULT_USER_ID,
            fileName: r.original_filename || `document_${bId}.pdf`,
            filePath: '',
            size: (r as any).file_size_bytes || (r as any).size || 1024 * 1024,
            uploadTimestamp: r.created_at ? new Date(r.created_at).getTime() : Date.now(),
            status: (r.status?.toUpperCase() as any) || 'ANALYZED',
            progress: 100,
            backendId: bId,
          });
        }
      }

      // 4. Create unified list
      const unified: UnifiedDocument[] = [];
      const seenBackendIds = new Set<string>();
      const seenFileNames = new Set<string>();

      for (const r of remoteDocs) {
        const bId = r.document_id || r.id || '';
        if (bId) seenBackendIds.add(bId);
        const filename = (r.original_filename || '').toLowerCase();
        if (filename) seenFileNames.add(filename);

        const matchedLocal = (bId ? localMap.get(bId) : null) || (filename ? localByName.get(filename) : null);
        const rStatus = (r.status || '').toLowerCase();
        const displayStatus = (rStatus === 'ready' || rStatus === 'analyzed' || rStatus === 'completed' || rStatus === 'indexed')
          ? 'ANALYZED'
          : (r.status?.toUpperCase() as any) || 'ANALYZED';

        unified.push({
          id: matchedLocal?.id ? String(matchedLocal.id) : bId,
          backendId: bId,
          fileName: r.original_filename || matchedLocal?.fileName || 'Document.pdf',
          fileType: r.file_type || (r.original_filename ? r.original_filename.split('.').pop() || 'pdf' : 'pdf'),
          size: (r as any).file_size_bytes || matchedLocal?.size || 0,
          uploadTimestamp: r.created_at ? new Date(r.created_at).getTime() : matchedLocal?.uploadTimestamp || Date.now(),
          status: displayStatus,
          progress: r.progress ?? 100,
          totalPages: r.total_pages,
          totalChunks: r.total_chunks,
          summary: r.summary,
          localPath: matchedLocal?.filePath,
        });
      }

      // Only push local offline files that do NOT already exist on the server
      for (const loc of localRows) {
        const locName = (loc.fileName || '').toLowerCase();
        const alreadyInRemote =
          (loc.backendId && seenBackendIds.has(loc.backendId)) ||
          (locName && seenFileNames.has(locName));

        if (!alreadyInRemote) {
          // If stuck in UPLOADING for >2 minutes, mark as SAVED_OFFLINE
          const ageMs = Date.now() - (loc.uploadTimestamp || 0);
          let locStatus = loc.status;
          if (locStatus === 'UPLOADING' && ageMs > 120000) {
            locStatus = 'SAVED_OFFLINE';
            void FileRepository.update({ ...loc, status: 'SAVED_OFFLINE' });
          }

          unified.push({
            id: String(loc.id),
            backendId: loc.backendId,
            fileName: loc.fileName,
            fileType: loc.fileName.split('.').pop() || 'file',
            size: loc.size,
            uploadTimestamp: loc.uploadTimestamp,
            status: locStatus,
            progress: loc.progress,
            localPath: loc.filePath,
          });
        }
      }

      if (!isMountedRef.current) return;
      setDocuments(unified);
      void qc.invalidateQueries({queryKey: queryKeys.documents.all});
    } catch (e) {
      if (isMountedRef.current) {
        setError(toUserFacingError(e));
      }
    } finally {
      if (isMountedRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [qc]);

  // Cleanup all background timers on unmount
  useEffect(() => {
    isMountedRef.current = true;
    const activePolls = activePollsRef.current;
    return () => {
      isMountedRef.current = false;
      if (pollRef.current) {
        clearInterval(pollRef.current);
        pollRef.current = null;
      }
      activePolls.forEach(timer => clearInterval(timer));
      activePolls.clear();
    };
  }, []);

  // Sync on screen focus
  useFocusEffect(
    useCallback(() => {
      void syncDocuments();
    }, [syncDocuments]),
  );

  // Dynamic poll: only poll every 3.5s IF there is an active upload or processing document
  const hasProcessing = documents.some(
    d => d.status === 'PROCESSING' || d.status === 'UPLOADING',
  );

  useEffect(() => {
    if (!hasProcessing) {
      if (pollRef.current) {
        clearInterval(pollRef.current);
        pollRef.current = null;
      }
      return;
    }

    if (!pollRef.current) {
      pollRef.current = setInterval(() => {
        void syncDocuments();
      }, 3500);
    }

    return () => {
      if (!hasProcessing && pollRef.current) {
        clearInterval(pollRef.current);
        pollRef.current = null;
      }
    };
  }, [hasProcessing, syncDocuments]);

  /**
   * Re-attempts server uploads for documents that were saved while offline
   * (status SAVED_OFFLINE). Triggered on pull-to-refresh and on reconnect.
   */
  const retryOfflineUploads = useCallback(async () => {
    try {
      const rows = await FileRepository.getAll(DEFAULT_USER_ID);
      const pending = rows.filter(r => (r.status === 'SAVED_OFFLINE' || r.status === 'FAILED') && r.filePath);
      for (const row of pending) {
        try {
          const res = await DocumentApi.upload(row.filePath, row.fileName);
          const docId = res.document_id || (res as any).id;
          const updated = await FileRepository.getById(row.id);
          if (updated) {
            await FileRepository.update({
              ...updated,
              status: 'ANALYZED',
              backendId: docId || updated.backendId,
              progress: 100,
            });
          }
          if (docId) {
            void DocumentApi.syncChunksToLocal(docId, row.id).catch(() => undefined);
          }
        } catch (err) {
          if (isNetworkError(err)) break; // still offline — stop this round
        }
      }
    } catch {
      // ignore — retried on the next refresh/reconnect
    }
  }, []);

  // Auto-retry offline-saved uploads as soon as connectivity returns
  useEffect(() => {
    if (isConnected === false) {
      reconnectedRef.current = true;
    } else if (isConnected === true && reconnectedRef.current) {
      reconnectedRef.current = false;
      void retryOfflineUploads().then(() => {
        void syncDocuments();
      });
    }
  }, [isConnected, retryOfflineUploads, syncDocuments]);

  const onRefresh = useCallback(() => {
    hapticFeedback.lightTick();
    setRefreshing(true);
    void retryOfflineUploads().then(() => {
      void syncDocuments();
    });
  }, [retryOfflineUploads, syncDocuments]);

  const handleUpload = async () => {
    try {
      const picked = await pickDocuments();
      if (!picked.length) return;

      const MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB
      const oversized = picked.filter(d => (d.size || 0) > MAX_FILE_SIZE_BYTES);
      if (oversized.length > 0) {
        Alert.alert(
          'File Exceeds 50 MB Limit',
          `The following document(s) exceed the 50 MB maximum supported size:\n\n` +
          oversized.map(d => `• ${d.name} (${formatBytes(d.size)})`).join('\n') +
          `\n\nPlease choose documents up to 50 MB each (PDF, DOCX, TXT, CSV, MD).`,
          [{ text: 'OK' }]
        );
      }

      const validDocs = picked.filter(d => (d.size || 0) <= MAX_FILE_SIZE_BYTES);
      if (!validDocs.length) return;

      setUploading(true);
      setUploadProgress(0);

      for (const doc of validDocs) {
        const copied = await copyToUploads(doc);
        const fileId = await FileRepository.insert({
          userId: DEFAULT_USER_ID,
          fileName: doc.name,
          filePath: copied.localPath,
          size: doc.size,
          uploadTimestamp: Date.now(),
          status: 'UPLOADING',
          progress: 0,
          backendId: null,
        });

        // Pre-index lightweight text files immediately on-device (TXT/CSV/MD/JSON).
        // For binary files (PDF/DOCX), skip synchronous JS decompression during upload
        // to prevent Hermes UI freezes/ANR and OOM crashes. The backend indexes binary files
        // in native C in <50ms and syncChunksToLocal caches the chunks locally on completion.
        if (isTextFileType(doc.name)) {
          void indexFileLocally(fileId, copied.localPath, doc.name, DEFAULT_USER_ID)
            .then(result => {
              if (result.chunks === 0 && result.extractionFailed) {
                showLocalNotification(
                  'Limited offline support',
                  `${doc.name} was stored, but no extractable text was found on-device. Offline queries won't use this file until the server processes it.`,
                  'ALERT',
                );
              }
            })
            .catch(() => undefined);
        }

        // 1. Optimistic insert in state for instant feedback
        const optimisticItem: UnifiedDocument = {
          id: String(fileId),
          backendId: null,
          fileName: doc.name,
          fileType: doc.name.split('.').pop() || 'file',
          size: doc.size,
          uploadTimestamp: Date.now(),
          status: 'UPLOADING',
          progress: 0,
          localPath: copied.localPath,
        };
        setDocuments(prev => [optimisticItem, ...prev.filter(d => d.id !== String(fileId))]);

        try {
          const res = await DocumentApi.upload(copied.localPath, doc.name, p => {
            setUploadProgress(p);
            setDocuments(prev =>
              prev.map(d => (d.id === String(fileId) ? { ...d, progress: p } : d)),
            );
            void FileRepository.getById(fileId).then(f => f && FileRepository.update({ ...f, progress: p }));
          });

          const docId = res.document_id || (res as any).id;
          const f = await FileRepository.getById(fileId);
          if (f) {
            await FileRepository.update({ ...f, status: 'PROCESSING', backendId: docId, progress: 100 });
          }

          setDocuments(prev =>
            prev.map(d =>
              d.id === String(fileId)
                ? { ...d, status: 'PROCESSING', backendId: docId, progress: 100 }
                : d,
            ),
          );
          showLocalNotification('Upload successful', `${doc.name} uploaded for AI analysis.`, 'SUCCESS');

          // 2. Auto-status polling: check immediately then every 2s
          if (docId) {
            let attempts = 0;
            let statusPoll: ReturnType<typeof setInterval> | null = null;
            const checkStatus = async () => {
              attempts++;
              try {
                const statusRes = await DocumentApi.getStatus(docId);
                const st = (statusRes.status || '').toLowerCase();
                if (st === 'ready' || st === 'analyzed' || st === 'indexed' || st === 'completed') {
                  if (statusPoll) {
                    clearInterval(statusPoll);
                    activePollsRef.current.delete(statusPoll);
                  }
                  const updatedF = await FileRepository.getById(fileId);
                  if (updatedF) {
                    await FileRepository.update({
                      ...updatedF,
                      status: 'ANALYZED',
                      progress: 100,
                    });
                  }
                  // Cache server-processed chunks on-device for offline RAG (PDF/DOCX included)
                  void DocumentApi.syncChunksToLocal(docId, fileId).catch(() => undefined);
                  setDocuments(prev =>
                    prev.map(d =>
                      d.backendId === docId || d.id === String(fileId)
                        ? { ...d, status: 'ANALYZED', progress: 100 }
                        : d,
                    ),
                  );
                  return true;
                } else if (st === 'failed' || attempts > 24) {
                  if (statusPoll) {
                    clearInterval(statusPoll);
                    activePollsRef.current.delete(statusPoll);
                  }
                  const finalStatus = st === 'failed' ? 'FAILED' : 'SAVED_OFFLINE';
                  const updatedF = await FileRepository.getById(fileId);
                  if (updatedF) {
                    await FileRepository.update({
                      ...updatedF,
                      status: finalStatus,
                    });
                  }
                  setDocuments(prev =>
                    prev.map(d =>
                      d.backendId === docId || d.id === String(fileId)
                        ? { ...d, status: finalStatus }
                        : d,
                    ),
                  );
                  if (st === 'failed') {
                    showLocalNotification('Processing Failed', `${doc.name} could not be indexed by server.`, 'ALERT');
                  }
                  return true;
                }
              } catch {
                if (attempts > 12) {
                  if (statusPoll) {
                    clearInterval(statusPoll);
                    activePollsRef.current.delete(statusPoll);
                  }
                  const updatedF = await FileRepository.getById(fileId);
                  if (updatedF) {
                    await FileRepository.update({
                      ...updatedF,
                      status: 'SAVED_OFFLINE',
                    });
                  }
                  setDocuments(prev =>
                    prev.map(d =>
                      d.backendId === docId || d.id === String(fileId)
                        ? { ...d, status: 'SAVED_OFFLINE' }
                        : d,
                    ),
                  );
                  return true;
                }
              }
              return false;
            };

            // Immediate check for instantaneous feedback
            void checkStatus().then(done => {
              if (!done) {
                statusPoll = setInterval(async () => {
                  const finished = await checkStatus();
                  if (finished && statusPoll) {
                    clearInterval(statusPoll);
                    activePollsRef.current.delete(statusPoll);
                  }
                }, 2000);
                activePollsRef.current.add(statusPoll);
              }
            });
          }
        } catch (e) {
          if (isNetworkError(e)) {
            // Server unreachable — keep the file safely on-device and retry later
            // Fully offline: index locally so the doc is queryable immediately (PDF/DOCX included)
            const localIdx = await indexFileLocally(fileId, copied.localPath, doc.name, DEFAULT_USER_ID);
            const f = await FileRepository.getById(fileId);
            if (f) await FileRepository.update({ ...f, status: 'SAVED_OFFLINE', progress: 100 });
            setDocuments(prev =>
              prev.map(d =>
                d.id === String(fileId)
                  ? { ...d, status: 'SAVED_OFFLINE', progress: 100, totalChunks: localIdx.chunks > 0 ? localIdx.chunks : d.totalChunks }
                  : d,
              ),
            );
            if (localIdx.chunks > 0) {
              showLocalNotification(
                'Saved & indexed offline',
                `${doc.name} is queryable on-device (${localIdx.chunks} chunks). It will upload automatically when the server returns.`,
                'INFO',
              );
            } else if (localIdx.extractionFailed) {
              showLocalNotification(
                'Saved offline — no extractable text',
                `${doc.name} is stored, but no text could be extracted on-device (e.g. a scanned/image-only PDF), so offline queries won't use it. It will be analyzed by the server when you're back online.`,
                'ALERT',
              );
            } else {
              showLocalNotification(
                'Saved offline',
                `${doc.name} is stored. On-device indexing isn't available for this file type; it will be analyzed by the server when you're back online.`,
                'INFO',
              );
            }
          } else {
            const f = await FileRepository.getById(fileId);
            if (f) await FileRepository.update({ ...f, status: 'FAILED' });
            setDocuments(prev =>
              prev.map(d => (d.id === String(fileId) ? { ...d, status: 'FAILED' } : d)),
            );
            showLocalNotification('Upload failed', toUserFacingError(e), 'ERROR');
          }
        }
      }
      void syncDocuments();
      void qc.invalidateQueries({queryKey: queryKeys.documents.all});
      void qc.invalidateQueries({queryKey: queryKeys.workspaces.all});
    } catch (e) {
      setError(toUserFacingError(e));
    } finally {
      setUploading(false);
      setUploadProgress(0);
    }
  };

  const executeDelete = async (doc: UnifiedDocument) => {
    if (doc.localPath) await deleteLocalFile(doc.localPath);
    if (Number(doc.id)) await FileRepository.delete(Number(doc.id));
    if (doc.backendId) {
      try {
        await DocumentApi.delete(doc.backendId);
      } catch { }
    }
    setDocuments(prev => prev.filter(d => d.id !== doc.id && d.backendId !== doc.backendId));
    void qc.invalidateQueries({queryKey: queryKeys.documents.all});
    void qc.invalidateQueries({queryKey: queryKeys.workspaces.all});
    showLocalNotification('Deleted', `${doc.fileName} removed.`, 'INFO');
  };

  const filteredDocs = useMemo(() => {
    return documents.filter(doc => {
      const matchesSearch =
        !searchQuery.trim() || doc.fileName.toLowerCase().includes(searchQuery.toLowerCase().trim());
      if (!matchesSearch) return false;
      if (activeFilter === 'ALL') return true;
      const typeInfo = getFileTypeInfo(doc.fileName);
      if (activeFilter === 'PDF') return typeInfo.label === 'PDF';
      if (activeFilter === 'DOCX') return typeInfo.label === 'DOCX';
      if (activeFilter === 'TXT') return typeInfo.label === 'TXT';
      return true;
    });
  }, [documents, searchQuery, activeFilter]);

  const pdfCount = useMemo(
    () => documents.filter(d => getFileTypeInfo(d.fileName).label === 'PDF').length,
    [documents],
  );
  const docxCount = useMemo(
    () => documents.filter(d => getFileTypeInfo(d.fileName).label === 'DOCX').length,
    [documents],
  );
  const txtCount = useMemo(
    () => documents.filter(d => getFileTypeInfo(d.fileName).label === 'TXT').length,
    [documents],
  );

  return (
    <UI.ErrorBoundary name="FilesScreen">
    <Screen scroll={false} edges={['top']} style={styles.screen}>
      {/* Studio Header Bar */}
      <View style={[styles.header, { backgroundColor: theme.colors.surface }]}>
        <View style={styles.headerTitleRow}>
          {useNewDesign ? (
            <UI.PressableScale
              onPress={() => appNav.openDrawer()}
              style={[
                styles.menuBtn,
                {
                  backgroundColor: theme.dark ? '#1B1C26' : '#FFFFFF',
                  borderColor: theme.colors.border,
                },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Open menu drawer">
              <Icon name="menu" size={20} color={theme.colors.textPrimary} />
            </UI.PressableScale>
          ) : (
            <Pressable
              onPress={() => appNav.openDrawer()}
              hitSlop={8}
              style={[
                styles.menuBtn,
                {
                  backgroundColor: theme.dark ? '#1B1C26' : '#FFFFFF',
                  borderColor: theme.colors.border,
                },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Open menu drawer">
              <Icon name="menu" size={20} color={theme.colors.textPrimary} />
            </Pressable>
          )}
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <AppText variant="title" weight="bold" size={isCompact ? 18 : 20} style={styles.headerTitle} numberOfLines={1}>
                Sources
              </AppText>
              {useNewDesign && (
                <UI.Badge
                  label={`${documents.length} Grounded`}
                  tone="info"
                  size="sm"
                />
              )}
            </View>
            <AppText size={12} color={theme.colors.textSecondary} numberOfLines={1}>
              {isCompact
                ? `${documents.length} ${documents.length === 1 ? 'source' : 'sources'}`
                : `${documents.length} grounded ${documents.length === 1 ? 'source' : 'sources'} for local AI`}
            </AppText>
          </View>
          {useNewDesign ? (
            <UI.PressableScale
              onPress={handleUpload}
              disabled={uploading}
              style={[
                styles.uploadHeaderBtn,
                { backgroundColor: theme.colors.primary },
                uploading && { opacity: 0.6 },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Add Source">
              {uploading ? (
                <ActivityIndicator size="small" color={theme.colors.onPrimary} />
              ) : (
                <>
                  <Icon name="plus" size={16} color={theme.colors.onPrimary} />
                  <AppText weight="bold" size={12} color={theme.colors.onPrimary} style={{ marginLeft: 3 }}>
                    {isCompact ? 'Add' : 'Add Source'}
                  </AppText>
                </>
              )}
            </UI.PressableScale>
          ) : (
            <Pressable
              onPress={handleUpload}
              disabled={uploading}
              accessibilityRole="button"
              accessibilityLabel="Add Source"
              style={[
                styles.uploadHeaderBtn,
                { backgroundColor: theme.colors.primary },
                uploading && { opacity: 0.6 },
              ]}>
              {uploading ? (
                <ActivityIndicator size="small" color={theme.colors.onPrimary} />
              ) : (
                <>
                  <Icon name="plus" size={16} color={theme.colors.onPrimary} />
                  <AppText weight="bold" size={12} color={theme.colors.onPrimary} style={{ marginLeft: 3 }}>
                    {isCompact ? 'Add' : 'Add Source'}
                  </AppText>
                </>
              )}
            </Pressable>
          )}
        </View>

        {/* Search Bar */}
        <View style={[styles.searchBar, { backgroundColor: theme.colors.surfaceContainerHigh, borderColor: theme.colors.outlineVariant }]}>
          <Icon name="magnify" size={18} color={theme.colors.textSecondary} />
          <TextInput
            placeholder="Search sources..."
            placeholderTextColor={theme.colors.textSecondary}
            value={searchQuery}
            onChangeText={setSearchQuery}
            style={[styles.searchInput, { color: theme.colors.textPrimary }]}
          />
          {searchQuery ? (
            <Pressable onPress={() => setSearchQuery('')} hitSlop={8} accessibilityLabel="Clear search">
              <Icon name="close-circle" size={16} color={theme.colors.textSecondary} />
            </Pressable>
          ) : null}
        </View>

        {/* Format Info Row (Subtle, non-dominating) */}
        <View style={styles.formatInfoRow}>
          <Icon name="information-outline" size={13} color={theme.colors.textSecondary} />
          <AppText size={11} color={theme.colors.textSecondary} style={{ marginLeft: 5 }}>
            PDF, DOCX, TXT, CSV, MD • Max 50 MB
          </AppText>
        </View>

        {/* Studio Filter Chips (Horizontally Scrollable) */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterScroll}>
          {useNewDesign ? (
            <UI.PressableScale
              accessibilityRole="button"
              accessibilityLabel="Filter by all file formats"
              onPress={() => setActiveFilter('ALL')}
              style={[
                styles.filterPill,
                {
                  backgroundColor:
                    activeFilter === 'ALL' ? theme.colors.primary : theme.colors.surfaceContainerHigh,
                  borderColor: activeFilter === 'ALL' ? theme.colors.primary : theme.colors.outlineVariant,
                },
              ]}>
              <AppText
                size={11}
                weight="bold"
                color={activeFilter === 'ALL' ? theme.colors.onPrimary : theme.colors.textSecondary}>
                All ({documents.length})
              </AppText>
            </UI.PressableScale>
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Filter by all file formats"
              onPress={() => setActiveFilter('ALL')}
              style={[
                styles.filterPill,
                {
                  backgroundColor:
                    activeFilter === 'ALL' ? theme.colors.primary : theme.colors.surfaceContainerHigh,
                  borderColor: activeFilter === 'ALL' ? theme.colors.primary : theme.colors.outlineVariant,
                },
              ]}>
              <AppText
                size={11}
                weight="bold"
                color={activeFilter === 'ALL' ? theme.colors.onPrimary : theme.colors.textSecondary}>
                All ({documents.length})
              </AppText>
            </Pressable>
          )}

          {useNewDesign ? (
            <UI.PressableScale
              accessibilityRole="button"
              accessibilityLabel="Filter by PDF documents"
              onPress={() => setActiveFilter('PDF')}
              style={[
                styles.filterPill,
                {
                  backgroundColor:
                    activeFilter === 'PDF' ? theme.colors.primary : theme.colors.surfaceContainerHigh,
                  borderColor: activeFilter === 'PDF' ? theme.colors.primary : theme.colors.outlineVariant,
                },
              ]}>
              <Icon
                name="file-pdf-box"
                size={14}
                color={activeFilter === 'PDF' ? theme.colors.onPrimary : '#EF4444'}
              />
              <AppText
                size={11}
                weight="bold"
                color={activeFilter === 'PDF' ? theme.colors.onPrimary : theme.colors.textSecondary}
                style={{ marginLeft: 4 }}>
                PDF ({pdfCount})
              </AppText>
            </UI.PressableScale>
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Filter by PDF documents"
              onPress={() => setActiveFilter('PDF')}
              style={[
                styles.filterPill,
                {
                  backgroundColor:
                    activeFilter === 'PDF' ? theme.colors.primary : theme.colors.surfaceContainerHigh,
                  borderColor: activeFilter === 'PDF' ? theme.colors.primary : theme.colors.outlineVariant,
                },
              ]}>
              <Icon
                name="file-pdf-box"
                size={14}
                color={activeFilter === 'PDF' ? theme.colors.onPrimary : '#EF4444'}
              />
              <AppText
                size={11}
                weight="bold"
                color={activeFilter === 'PDF' ? theme.colors.onPrimary : theme.colors.textSecondary}
                style={{ marginLeft: 4 }}>
                PDF ({pdfCount})
              </AppText>
            </Pressable>
          )}

          {useNewDesign ? (
            <UI.PressableScale
              accessibilityRole="button"
              accessibilityLabel="Filter by Word documents"
              onPress={() => setActiveFilter('DOCX')}
              style={[
                styles.filterPill,
                {
                  backgroundColor:
                    activeFilter === 'DOCX' ? theme.colors.primary : theme.colors.surfaceContainerHigh,
                  borderColor: activeFilter === 'DOCX' ? theme.colors.primary : theme.colors.outlineVariant,
                },
              ]}>
              <Icon
                name="file-word-box"
                size={14}
                color={activeFilter === 'DOCX' ? theme.colors.onPrimary : '#60A5FA'}
              />
              <AppText
                size={11}
                weight="bold"
                color={activeFilter === 'DOCX' ? theme.colors.onPrimary : theme.colors.textSecondary}
                style={{ marginLeft: 4 }}>
                Word ({docxCount})
              </AppText>
            </UI.PressableScale>
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Filter by Word documents"
              onPress={() => setActiveFilter('DOCX')}
              style={[
                styles.filterPill,
                {
                  backgroundColor:
                    activeFilter === 'DOCX' ? theme.colors.primary : theme.colors.surfaceContainerHigh,
                  borderColor: activeFilter === 'DOCX' ? theme.colors.primary : theme.colors.outlineVariant,
                },
              ]}>
              <Icon
                name="file-word-box"
                size={14}
                color={activeFilter === 'DOCX' ? theme.colors.onPrimary : '#60A5FA'}
              />
              <AppText
                size={11}
                weight="bold"
                color={activeFilter === 'DOCX' ? theme.colors.onPrimary : theme.colors.textSecondary}
                style={{ marginLeft: 4 }}>
                Word ({docxCount})
              </AppText>
            </Pressable>
          )}

          {useNewDesign ? (
            <UI.PressableScale
              accessibilityRole="button"
              accessibilityLabel="Filter by plain text files"
              onPress={() => setActiveFilter('TXT')}
              style={[
                styles.filterPill,
                {
                  backgroundColor:
                    activeFilter === 'TXT' ? theme.colors.primary : theme.colors.surfaceContainerHigh,
                  borderColor: activeFilter === 'TXT' ? theme.colors.primary : theme.colors.outlineVariant,
                },
              ]}>
              <Icon
                name="file-document-outline"
                size={14}
                color={activeFilter === 'TXT' ? theme.colors.onPrimary : '#34D399'}
              />
              <AppText
                size={11}
                weight="bold"
                color={activeFilter === 'TXT' ? theme.colors.onPrimary : theme.colors.textSecondary}
                style={{ marginLeft: 4 }}>
                Text ({txtCount})
              </AppText>
            </UI.PressableScale>
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Filter by plain text files"
              onPress={() => setActiveFilter('TXT')}
              style={[
                styles.filterPill,
                {
                  backgroundColor:
                    activeFilter === 'TXT' ? theme.colors.primary : theme.colors.surfaceContainerHigh,
                  borderColor: activeFilter === 'TXT' ? theme.colors.primary : theme.colors.outlineVariant,
                },
              ]}>
              <Icon
                name="file-document-outline"
                size={14}
                color={activeFilter === 'TXT' ? theme.colors.onPrimary : '#34D399'}
              />
              <AppText
                size={11}
                weight="bold"
                color={activeFilter === 'TXT' ? theme.colors.onPrimary : theme.colors.textSecondary}
                style={{ marginLeft: 4 }}>
                Text ({txtCount})
              </AppText>
            </Pressable>
          )}
        </ScrollView>
      </View>

      {/* Upload Progress Bar */}
      {uploading ? (
        <View style={[styles.uploadBanner, { backgroundColor: theme.colors.primaryContainer }]}>
          <View style={styles.uploadBannerRow}>
            <ActivityIndicator size="small" color={theme.colors.primary} />
            <AppText size={13} weight="bold" color={theme.colors.primary} style={{ marginLeft: 8, flex: 1 }}>
              Indexing source for studio RAG... {uploadProgress > 0 ? `${uploadProgress}%` : ''}
            </AppText>
          </View>
          <View style={[styles.progressBarBg, { backgroundColor: theme.colors.surface }]}>
            <View
              style={[
                styles.progressBarFill,
                { backgroundColor: theme.colors.primary, width: `${Math.max(uploadProgress, 15)}%` },
              ]}
            />
          </View>
        </View>
      ) : null}

      {/* Document List */}
      {loading ? (
        <View style={{ padding: spacing.lg }}>
          <DocumentListSkeleton count={5} />
        </View>
      ) : filteredDocs.length === 0 ? (
        (() => {
          const hasQuery = Boolean(searchQuery.trim());
          const hasFilter = activeFilter !== 'ALL';
          const filterLabel =
            activeFilter === 'DOCX' ? 'Word' : activeFilter === 'TXT' ? 'text' : activeFilter;
          const emptyTitle = hasQuery
            ? 'No matching sources'
            : hasFilter
              ? `No ${filterLabel} documents found`
              : 'No sources uploaded yet';
          const emptyMsg = hasQuery
            ? 'Try searching with a different filename or clear the search filter.'
            : hasFilter
              ? `You have ${documents.length} grounded ${documents.length === 1 ? 'source' : 'sources'} in other formats. Show all sources or upload a ${filterLabel} document.`
              : 'Add PDF, Word, or text documents (up to 50 MB each) to ground your AI assistant with verified source citations.';
          const emptyActionLabel = hasQuery
            ? 'Clear Search'
            : hasFilter
              ? 'Show All Sources'
              : '+ Add First Source';
          const emptyAction = hasQuery
            ? () => setSearchQuery('')
            : hasFilter
              ? () => setActiveFilter('ALL')
              : handleUpload;

          return useNewDesign ? (
            <UI.EmptyState
              icon={hasFilter ? 'filter-off-outline' : 'file-document-outline'}
              title={emptyTitle}
              message={emptyMsg}
              actionLabel={emptyActionLabel}
              onAction={emptyAction}
            />
          ) : (
            <EmptyState
              icon={hasFilter ? 'filter-off-outline' : 'file-upload-outline'}
              title={emptyTitle}
              message={emptyMsg}
              actionLabel={emptyActionLabel}
              onAction={emptyAction}
            />
          );
        })()
      ) : (
        <FlatList
          data={filteredDocs}
          keyExtractor={item => item.backendId || item.id}
          initialNumToRender={10}
          maxToRenderPerBatch={8}
          windowSize={7}
          removeClippedSubviews={Platform.OS === 'android'}
          updateCellsBatchingPeriod={40}
          contentContainerStyle={[styles.listContent, { paddingBottom: Math.max(insets.bottom + 84, 100) }]}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={theme.colors.primary}
            />
          }
          renderItem={({ item, index: _index }) => {
            const typeInfo = getFileTypeInfo(item.fileName);
            const docId = item.backendId || (item.id != null ? String(item.id) : null);

            return (
              <View
                style={[
                  styles.compactDocRow,
                  {
                    backgroundColor: theme.colors.surface,
                    borderColor: theme.colors.outlineVariant,
                  },
                ]}>
                {useNewDesign ? (
                  <UI.PressableScale
                    onPress={() => {
                      if (docId) {
                        appNav.openDocumentViewer({
                          documentId: docId,
                          fileName: item.fileName,
                        });
                      }
                    }}
                    onLongPress={() => setActiveMenuDoc(item)}
                    accessibilityRole="button"
                    accessibilityLabel={`Document: ${item.fileName}`}
                    style={styles.docMainPressable}>
                    {/* Left: Icon Box */}
                    <View style={[styles.docIconBox, { backgroundColor: typeInfo.bgColor }]}>
                      <Icon name={typeInfo.icon} size={20} color={typeInfo.color} />
                    </View>

                    {/* Middle: Title & Metadata */}
                    <View style={styles.docInfoCol}>
                      <AppText weight="bold" size={13} numberOfLines={1} style={{ color: theme.colors.textPrimary }}>
                        {item.fileName}
                      </AppText>
                      <View style={styles.docMetaRow}>
                        <StatusChip state={docStateFromStatus(item.status, Boolean(item.backendId))} />
                        <AppText size={11} color={theme.colors.textSecondary}>
                          • {typeInfo.label}
                        </AppText>
                        {item.size > 0 ? (
                          <AppText size={11} color={theme.colors.textSecondary}>
                            • {formatBytes(item.size)}
                          </AppText>
                        ) : null}
                        {item.totalChunks ? (
                          <AppText size={11} color={theme.colors.textSecondary}>
                            • {item.totalChunks} {item.totalChunks === 1 ? 'chunk' : 'chunks'}
                          </AppText>
                        ) : null}
                      </View>
                    </View>
                  </UI.PressableScale>
                ) : (
                  <Pressable
                    onPress={() => {
                      if (docId) {
                        appNav.openDocumentViewer({
                          documentId: docId,
                          fileName: item.fileName,
                        });
                      }
                    }}
                    onLongPress={() => setActiveMenuDoc(item)}
                    accessibilityRole="button"
                    accessibilityLabel={`Document: ${item.fileName}`}
                    style={styles.docMainPressable}>
                    {/* Left: Icon Box */}
                    <View style={[styles.docIconBox, { backgroundColor: typeInfo.bgColor }]}>
                      <Icon name={typeInfo.icon} size={20} color={typeInfo.color} />
                    </View>

                    {/* Middle: Title & Metadata */}
                    <View style={styles.docInfoCol}>
                      <AppText weight="bold" size={13} numberOfLines={1} style={{ color: theme.colors.textPrimary }}>
                        {item.fileName}
                      </AppText>
                      <View style={styles.docMetaRow}>
                        <StatusChip state={docStateFromStatus(item.status, Boolean(item.backendId))} />
                        <AppText size={11} color={theme.colors.textSecondary}>
                          • {typeInfo.label}
                        </AppText>
                        {item.size > 0 ? (
                          <AppText size={11} color={theme.colors.textSecondary}>
                            • {formatBytes(item.size)}
                          </AppText>
                        ) : null}
                        {item.totalChunks ? (
                          <AppText size={11} color={theme.colors.textSecondary}>
                            • {item.totalChunks} {item.totalChunks === 1 ? 'chunk' : 'chunks'}
                          </AppText>
                        ) : null}
                      </View>
                    </View>
                  </Pressable>
                )}

                {/* Right: Inline Ask Pill & 3-Dots Menu */}
                <View style={styles.docRightActions}>
                  {useNewDesign ? (
                    <UI.PressableScale
                      onPress={() => {
                        if (docId) {
                          appNav.openChat('', docId);
                        } else {
                          appNav.openChat();
                        }
                      }}
                      style={[
                        styles.inlineAskPill,
                        {
                          backgroundColor: `${theme.colors.primary}18`,
                          borderColor: `${theme.colors.primary}33`,
                        },
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={`Ask AI about ${item.fileName}`}>
                      <Icon name="chat-processing-outline" size={12} color={theme.colors.primary} />
                      <AppText size={11} weight="bold" color={theme.colors.primary} style={{ marginLeft: 3 }}>
                        Ask
                      </AppText>
                    </UI.PressableScale>
                  ) : (
                    <Pressable
                      onPress={() => {
                        if (docId) {
                          appNav.openChat('', docId);
                        } else {
                          appNav.openChat();
                        }
                      }}
                      hitSlop={6}
                      style={[
                        styles.inlineAskPill,
                        {
                          backgroundColor: `${theme.colors.primary}18`,
                          borderColor: `${theme.colors.primary}33`,
                        },
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={`Ask AI about ${item.fileName}`}>
                      <Icon name="chat-processing-outline" size={12} color={theme.colors.primary} />
                      <AppText size={11} weight="bold" color={theme.colors.primary} style={{ marginLeft: 3 }}>
                        Ask
                      </AppText>
                    </Pressable>
                  )}

                  {useNewDesign ? (
                    <UI.PressableScale
                      onPress={() => setActiveMenuDoc(item)}
                      style={[styles.threeDotsBtnCompact, { backgroundColor: theme.colors.surfaceContainerHigh }]}
                      accessibilityRole="button"
                      accessibilityLabel={`Options for ${item.fileName}`}>
                      <Icon name="dots-vertical" size={16} color={theme.colors.textSecondary} />
                    </UI.PressableScale>
                  ) : (
                    <Pressable
                      onPress={() => setActiveMenuDoc(item)}
                      hitSlop={8}
                      style={[styles.threeDotsBtnCompact, { backgroundColor: theme.colors.surfaceContainerHigh }]}
                      accessibilityRole="button"
                      accessibilityLabel={`Options for ${item.fileName}`}>
                      <Icon name="dots-vertical" size={16} color={theme.colors.textSecondary} />
                    </Pressable>
                  )}
                </View>
              </View>
            );
          }}
        />
      )}



      {/* Premium action sheet for a document */}
      <ActionSheet
        visible={Boolean(activeMenuDoc)}
        onClose={() => setActiveMenuDoc(null)}
        title={activeMenuDoc?.fileName}
        subtitle={activeMenuDoc ? `${getFileTypeInfo(activeMenuDoc.fileName).label} • ${formatBytes(activeMenuDoc.size)} • ${formatRelativeTime(activeMenuDoc.uploadTimestamp)}` : undefined}
        headerIcon={{
          icon: getFileTypeInfo(activeMenuDoc?.fileName ?? 'file').icon,
          color: getFileTypeInfo(activeMenuDoc?.fileName ?? 'file').color,
          bg: getFileTypeInfo(activeMenuDoc?.fileName ?? 'file').bgColor,
        }}
        actions={[
          {
            key: 'ask',
            icon: 'chat-processing-outline',
            iconColor: theme.colors.primary,
            iconBg: `${theme.colors.primary}18`,
            label: 'Ask AI (Q&A)',
            description: "Chat with AI grounded on this document's content",
            onPress: () => {
              const doc = activeMenuDoc;
              setActiveMenuDoc(null);
              const docId = doc?.backendId || (doc?.id != null ? String(doc.id) : undefined);
              if (docId) {
                appNav.openChat('', docId);
              } else {
                appNav.openChat();
              }
            },
          },
          {
            key: 'view',
            icon: 'eye-outline',
            iconColor: '#2563EB',
            iconBg: 'rgba(37, 99, 235, 0.12)',
            label: 'View Document',
            description: 'Preview pages, zoom, and search document text',
            onPress: () => {
              const doc = activeMenuDoc;
              setActiveMenuDoc(null);
              const docId = doc?.backendId || (doc?.id != null ? String(doc.id) : undefined);
              if (docId && doc) {
                appNav.openDocumentViewer({
                  documentId: docId,
                  fileName: doc.fileName,
                });
              }
            },
          },
          {
            key: 'summary',
            icon: 'text-box-search-outline',
            iconColor: '#10B981',
            iconBg: 'rgba(16, 185, 129, 0.12)',
            label: 'Read Summary & Details',
            description: 'Extracted key insights, topics, and structured data',
            onPress: () => {
              const doc = activeMenuDoc;
              setActiveMenuDoc(null);
              const docId = doc?.backendId || (doc?.id != null ? String(doc.id) : undefined);
              if (docId && doc) {
                appNav.openDocumentDetail({
                  documentId: docId,
                  fileName: doc.fileName,
                  status: doc.status,
                  summary: doc.summary,
                });
              }
            },
          },
          {
            key: 'flashcards',
            icon: 'cards-outline',
            iconColor: '#8B5CF6',
            iconBg: 'rgba(139, 92, 246, 0.12)',
            label: 'Study Flashcards',
            description: 'Interactive question & answer recall cards with flip mode',
            onPress: () => {
              const doc = activeMenuDoc;
              setActiveMenuDoc(null);
              const docId = doc?.backendId || (doc?.id != null ? String(doc.id) : undefined);
              if (docId) {
                appNav.openSlides({
                  topic: `Flashcards: ${doc?.fileName || 'Document'}`,
                  fileName: doc?.fileName,
                  documentId: docId,
                  flashcardMode: true,
                });
              }
            },
          },
          {
            key: 'slides',
            icon: 'presentation-play',
            iconColor: '#3B82F6',
            iconBg: 'rgba(59, 130, 246, 0.12)',
            label: 'AI Presentation Slides',
            description: 'Generate presentation deck with speaker notes and cards',
            onPress: () => {
              const doc = activeMenuDoc;
              setActiveMenuDoc(null);
              const docId = doc?.backendId || (doc?.id != null ? String(doc.id) : undefined);
              if (docId) {
                appNav.openSlides({
                  topic: `Overview: ${doc?.fileName || 'Document'}`,
                  fileName: doc?.fileName,
                  documentId: docId,
                });
              }
            },
          },
          {
            key: 'download',
            icon: 'download-outline',
            iconColor: '#F59E0B',
            iconBg: 'rgba(245, 158, 11, 0.12)',
            label: 'Download Original File',
            description: 'Save file to your local device storage',
            onPress: () => {
              const doc = activeMenuDoc;
              setActiveMenuDoc(null);
              if (doc?.backendId) {
                setDownloadingId(doc.backendId);
                DocumentApi.downloadFile(doc.backendId, doc.fileName).finally(() =>
                  setDownloadingId(null),
                );
              }
            },
          },
          {
            key: 'delete',
            icon: 'trash-can-outline',
            iconColor: theme.colors.error,
            iconBg: 'rgba(239, 68, 68, 0.12)',
            label: 'Delete Document',
            description: 'Permanently remove document and all RAG vector chunks',
            destructive: true,
            onPress: () => {
              const doc = activeMenuDoc;
              setActiveMenuDoc(null);
              if (doc) setPendingDelete(doc);
            },
          },
        ]}
      />

      {/* Delete Confirmation */}
      {/* Delete Confirmation */}
      <ConfirmDialog
        visible={Boolean(pendingDelete)}
        title="Delete Document"
        message={`Are you sure you want to remove "${pendingDelete?.fileName}"? This will delete the document and its AI indexed chunks.`}
        confirmLabel="Delete"
        destructive
        onConfirm={() => {
          if (pendingDelete) executeDelete(pendingDelete);
          setPendingDelete(null);
        }}
        onCancel={() => setPendingDelete(null)}
      />
    </Screen>
    </UI.ErrorBoundary>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(150, 150, 150, 0.1)',
    width: '100%',
    maxWidth: 900,
    alignSelf: 'center',
  },
  studioBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  studioBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.full,
    borderWidth: 1,
  },
  headerTitle: {
    letterSpacing: -0.3,
    marginBottom: 2,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  menuBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    marginRight: 10,
    marginTop: 2,
  },
  uploadHeaderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.full,
    gap: 4,
    marginTop: 6,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: radius.md,
    borderWidth: 1,
    marginBottom: spacing.sm,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 0,
    fontSize: 13,
    marginLeft: 8,
  },
  filterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingBottom: spacing.xs,
  },
  filterPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.md,
    borderCurve: 'continuous',
    borderWidth: 1,
  },
  uploadBanner: {
    margin: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
  },
  uploadBannerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  progressBarBg: {
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 3,
  },
  listContent: {
    padding: spacing.lg,
    paddingBottom: 40,
    gap: spacing.sm,
    width: '100%',
    maxWidth: 900,
    alignSelf: 'center',
  },
  compactDocRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: radius.lg,
    borderCurve: 'continuous',
    borderWidth: 1,
    gap: 10,
  },
  docMainPressable: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minWidth: 0,
  },
  docIconBox: {
    width: 38,
    height: 38,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  docInfoCol: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  docMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 5,
  },
  docRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  inlineAskPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: radius.full,
    borderWidth: 1,
  },
  threeDotsBtnCompact: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
  },
  formatInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
    marginBottom: spacing.xs,
  },
  filterScroll: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingBottom: 2,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  actionSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: spacing['2xl'],
    paddingBottom: 36,
    gap: spacing.sm,
    width: '100%',
    maxWidth: 580,
    alignSelf: 'center',
  },
  sheetHandleDot: {
    alignSelf: 'center',
    width: 42,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(128,128,138,0.35)',
    marginBottom: 4,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingBottom: spacing.xs,
  },
  sheetIconBox: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetDivider: {
    height: 1,
    marginVertical: spacing.sm,
  },
  sheetActionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    gap: spacing.md,
    borderRadius: radius.md,
  },
  actionIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
