/**
 * WorkspacesScreen — Google NotebookLM Studio Workspaces
 * Organize knowledge bases, study notebooks, and multi-source research.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Keyboard,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatBytes } from '../utils/format';
import { useFocusEffect } from '@react-navigation/native';
import { useQueryClient } from '@tanstack/react-query';
import { Screen } from '../components/Screen';
import { AppText } from '../components/AppText';
import { Button } from '../components/Button';
import { FormField } from '../components/FormField';
import { Icon } from '../components/Icon';
import { ConfirmDialog, SearchBar } from '../components/Misc';
import { EmptyState, ErrorState } from '../components/States';
import { CardGridSkeleton } from '../components/Loader';
import { hapticFeedback } from '../services/hapticService';
import {
  useWorkspaces,
  useCreateWorkspace,
  useDeleteWorkspace,
  useDocuments,
  useWorkspaceDocuments,
  useLocalFiles,
  useAttachWorkspaceDocument,
  useDetachWorkspaceDocument,
} from '../hooks/useAppData';
import { useToast } from '../context/ToastContext';
import { useAppNavigation } from '../hooks/useAppNavigation';
import { useTheme } from '../theme/useTheme';
import { radius, spacing, elevation } from '../theme/spacing';
import { PressableScale, ActionSheet } from '../components/Premium';
import { toUserFacingError } from '../api/client';
import { resolveWorkspaceId } from '../types/api-models';
import type { WorkspaceInfo } from '../types/api-models';
import type { DocumentInfo } from '../types/api';
import { DEFAULT_USER_ID } from '../constants/storage';
import { FileRepository } from '../services/localDb';
import { pickDocuments, copyToUploads } from '../services/fileService';
import { DocumentApi } from '../api';
import { queryKeys } from '../constants/queryKeys';
import * as UI from '../components/ui';
import { useSettingsStore } from '../store/settingsStore';

const WorkspacesScreenContent: React.FC = () => {
  const theme = useTheme();
  const appNav = useAppNavigation();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const { data, isLoading, isError, refetch } = useWorkspaces();
  const createWs = useCreateWorkspace();
  const deleteWs = useDeleteWorkspace();
  const [query, setQuery] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<WorkspaceInfo | null>(null);
  const { width: windowWidth, height: screenHeight } = useWindowDimensions();
  const isTablet = windowWidth >= 700;
  const isCompact = windowWidth < 360;
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const onShow = (e: any) => {
      const h = e?.endCoordinates?.height ?? 0;
      setKeyboardHeight(h);
    };
    const onHide = () => {
      setKeyboardHeight(0);
    };

    const showSub = Keyboard.addListener(showEvent, onShow);
    const hideSub = Keyboard.addListener(hideEvent, onHide);

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);

  /* ------------------- Manage-documents-in-workspace flow ------------------- */
  const toast = useToast();
  const { data: allDocs, refetch: refetchDocs } = useDocuments();
  const { data: localFiles, refetch: refetchLocalFiles } = useLocalFiles();
  const attachDoc = useAttachWorkspaceDocument();
  const detachDoc = useDetachWorkspaceDocument();
  const [manageFor, setManageFor] = useState<WorkspaceInfo | null>(null);
  const [docQuery, setDocQuery] = useState('');
  const [busyDocId, setBusyDocId] = useState<string | null>(null);
  const [isUploadingDoc, setIsUploadingDoc] = useState(false);
  const [wsActions, setWsActions] = useState<WorkspaceInfo | null>(null);

  const manageId = manageFor ? resolveWorkspaceId(manageFor) : null;
  const { data: wsDocs, refetch: refetchWsDocs } = useWorkspaceDocuments(manageId);

  // Automatically refresh workspaces & documents whenever screen comes into focus
  useFocusEffect(
    useCallback(() => {
      void refetch?.();
      void refetchDocs?.();
      void refetchLocalFiles?.();
    }, [refetch, refetchDocs, refetchLocalFiles]),
  );

  const attachedIds = useMemo(() => {
    const ids = new Set<string>();
    (manageFor?.document_ids ?? []).forEach(id => {
      if (id) ids.add(String(id));
    });
    (wsDocs ?? []).forEach(d => {
      const id = d.document_id || d.id || (d as any)._id;
      if (id) ids.add(String(id));
    });
    return ids;
  }, [manageFor, wsDocs]);

  /** Documents eligible for this workspace: remote docs + attached docs + local files. */
  const availableDocs = useMemo(() => {
    const q = docQuery.trim().toLowerCase();
    const map = new Map<string, DocumentInfo>();

    // 1. Remote user library documents
    (allDocs ?? []).forEach(d => {
      const key = d.document_id || d.id || (d as any)._id;
      if (key) map.set(String(key), d);
    });

    // 2. Attached workspace documents
    (wsDocs ?? []).forEach(d => {
      const key = d.document_id || d.id || (d as any)._id;
      if (key) map.set(String(key), d);
    });

    // 3. Local offline documents (skip if already represented by remote file with same name)
    (localFiles ?? []).forEach(f => {
      const key = f.backendId || String(f.id);
      const fname = (f.fileName || '').toLowerCase();
      const alreadyHas = map.has(key) || Array.from(map.values()).some(d => (d.original_filename || '').toLowerCase() === fname);
      if (!alreadyHas) {
        map.set(key, {
          document_id: f.backendId || String(f.id),
          id: f.backendId || String(f.id),
          original_filename: f.fileName,
          file_type: f.fileName.split('.').pop() || 'file',
          file_size_bytes: f.size,
          total_chunks: 0,
          status: f.status?.toLowerCase() || 'ready',
          created_at: new Date(f.uploadTimestamp).toISOString(),
        } as DocumentInfo);
      }
    });

    let list = Array.from(map.values());

    if (q) {
      list = list.filter(d => (d.original_filename ?? '').toLowerCase().includes(q));
    }

    // Sort: attached documents first, then alphabetically by name
    list.sort((a, b) => {
      const aId = String(a.document_id || a.id || (a as any)._id || '');
      const bId = String(b.document_id || b.id || (b as any)._id || '');
      const aAttached = attachedIds.has(aId) || (manageId && a.workspace_id === manageId);
      const bAttached = attachedIds.has(bId) || (manageId && b.workspace_id === manageId);
      if (aAttached && !bAttached) return -1;
      if (!aAttached && bAttached) return 1;
      return (a.original_filename || '').localeCompare(b.original_filename || '');
    });

    return list;
  }, [allDocs, wsDocs, localFiles, docQuery, attachedIds, manageId]);

  const openManage = (ws: WorkspaceInfo) => {
    setDocQuery('');
    setManageFor(ws);
    void refetchDocs?.();
    void refetchLocalFiles?.();
  };

  const toggleAttach = async (doc: DocumentInfo, attached: boolean) => {
    if (!manageFor) return;
    const wsId = resolveWorkspaceId(manageFor);
    const docId = doc.document_id || doc.id || (doc as any)._id;
    if (!wsId || !docId) return;
    let strDocId = String(docId);
    setBusyDocId(strDocId);
    try {
      if (attached) {
        await detachDoc.mutateAsync({ workspaceId: wsId, docId: strDocId });
        toast.success(`Removed "${doc.original_filename}" from ${manageFor.name}`);
      } else {
        const isHexId = /^[0-9a-fA-F]{24}$/.test(strDocId);
        if (!isHexId) {
          const localFile = await FileRepository.getByBackendOrLocalId(strDocId);
          if (localFile?.filePath) {
            toast.info(`Uploading "${doc.original_filename}" to server...`);
            const upRes = await DocumentApi.upload(localFile.filePath, localFile.fileName, undefined, wsId);
            const newBackendId = upRes.document_id || (upRes as any).id || (upRes as any)._id;
            if (newBackendId) {
              strDocId = String(newBackendId);
              await FileRepository.update({ ...localFile, backendId: strDocId, status: 'ANALYZED' });
            }
          }
        }
        await attachDoc.mutateAsync({ workspaceId: wsId, docId: strDocId });
        toast.success(`Added "${doc.original_filename}" to ${manageFor.name}`);
      }
      // Optimistically update sheet state
      setManageFor(prev =>
        prev
          ? {
            ...prev,
            document_ids: attached
              ? (prev.document_ids ?? []).filter(d => String(d) !== strDocId)
              : [...(prev.document_ids ?? []), strDocId],
          }
          : prev,
      );
      void refetchWsDocs?.();
      void refetchDocs?.();
      void refetch?.();
    } catch (e) {
      toast.error(toUserFacingError(e));
    } finally {
      setBusyDocId(null);
    }
  };

  const handleUploadDocToWorkspace = async () => {
    if (!manageFor) return;
    const wsId = resolveWorkspaceId(manageFor);
    if (!wsId) return;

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

      setIsUploadingDoc(true);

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

        try {
          const res = await DocumentApi.upload(copied.localPath, doc.name, undefined, wsId);
          const backendDocId = res.document_id || (res as any).id || (res as any)._id;
          if (backendDocId) {
            const f = await FileRepository.getById(fileId);
            if (f) {
              await FileRepository.update({ ...f, status: 'ANALYZED', backendId: backendDocId, progress: 100 });
            }
            try {
              await attachDoc.mutateAsync({ workspaceId: wsId, docId: String(backendDocId) });
            } catch {
              // Upload with workspace_id already attaches the document on backend
            }
            setManageFor(prev =>
              prev
                ? {
                  ...prev,
                  document_ids: [...(prev.document_ids ?? []), String(backendDocId)],
                }
                : prev,
            );
          }
          toast.success(`Added "${doc.name}" to ${manageFor.name}`);
        } catch (uploadErr) {
          toast.error(toUserFacingError(uploadErr));
        }
      }

      void refetchDocs?.();
      void refetchWsDocs?.();
      void refetch?.();
      void queryClient.invalidateQueries({ queryKey: queryKeys.workspaces.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.documents.all });
    } catch (e) {
      toast.error(toUserFacingError(e));
    } finally {
      setIsUploadingDoc(false);
    }
  };
  /* -------------------------------------------------------------------------- */

  const filtered = useMemo(() => {
    const list = data ?? [];
    if (!query.trim()) return list;
    const q = query.toLowerCase();
    return list.filter(w => w.name?.toLowerCase().includes(q) || w.description?.toLowerCase().includes(q));
  }, [data, query]);

  const totalSourcesCount = useMemo(() => {
    return (data ?? []).reduce((acc, w) => acc + (w.document_ids?.length || 0), 0);
  }, [data]);

  const submitCreate = async () => {
    if (!name.trim()) return setCreateError('Workspace name is required.');
    setCreateError(null);
    try {
      await createWs.mutateAsync({ name: name.trim(), description: desc.trim(), documentIds: [] });
      setShowCreate(false);
      setName('');
      setDesc('');
    } catch (e) {
      setCreateError(toUserFacingError(e));
    }
  };

  return (
    <Screen
      edges={['top']}
      contentContainerStyle={[
        styles.container,
        {
          paddingHorizontal: isCompact ? spacing.md : spacing.lg,
          maxWidth: isTablet ? 980 : undefined,
          alignSelf: isTablet ? 'center' : undefined,
          width: '100%',
        },
      ]}>
      {/* Modern Top App Bar */}
      <View style={styles.header}>
        <Pressable
          onPress={() => appNav.openDrawer()}
          hitSlop={8}
          style={[
            styles.drawerMenuBtn,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.border,
            },
          ]}
          accessibilityRole="button"
          accessibilityLabel="Open menu drawer">
          <Icon name="menu" size={20} color={theme.colors.textPrimary} />
        </Pressable>
        <View style={{ flex: 1, minWidth: 0 }}>
          <AppText variant="title" weight="bold" size={20} color={theme.colors.textPrimary} numberOfLines={1} style={styles.headerTitle}>
            Workspaces
          </AppText>
          <AppText size={12} color={theme.colors.textSecondary} numberOfLines={1}>
            {filtered.length} {filtered.length === 1 ? 'workspace' : 'workspaces'} • {totalSourcesCount} {totalSourcesCount === 1 ? 'source' : 'sources'}
          </AppText>
        </View>

        <Pressable
          onPress={() => setShowCreate(true)}
          style={[styles.headerAddBtn, { backgroundColor: theme.colors.primary }]}
          accessibilityRole="button"
          accessibilityLabel="New Workspace">
          <Icon name="plus" size={16} color={theme.colors.onPrimary} />
          <AppText size={12} weight="bold" color={theme.colors.onPrimary} style={{ marginLeft: 4 }}>
            New
          </AppText>
        </Pressable>
      </View>

      {/* Search Bar */}
      <SearchBar
        value={query}
        onChangeText={setQuery}
        placeholder={isCompact ? 'Search workspaces...' : 'Search workspaces & knowledge bases...'}
      />

      {/* Workspaces List */}
      <View style={styles.flex}>
        {isLoading && (!data || (data as any[]).length === 0) ? (
          <View style={{ padding: spacing.md }}>
            <CardGridSkeleton count={4} />
          </View>
        ) : isError && (!data || (data as any[]).length === 0) ? (
          <ErrorState
            message="Could not connect to server to fetch workspaces. You can still create notebooks or pull down to retry."
            onRetry={() => {
              hapticFeedback.lightTick();
              void refetch();
            }}
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            title={query ? 'No matching workspaces' : 'No workspaces yet'}
            message={
              query
                ? 'Try searching with a different title or keyword.'
                : 'Create a workspace to group research papers, notes, or project documents with private local AI.'
            }
            icon="folder-outline"
            actionLabel="+ Create Workspace"
            onAction={() => {
              hapticFeedback.lightTick();
              setShowCreate(true);
            }}
          />
        ) : (
          <FlatList
            key={isTablet ? 'tablet-grid-2col' : 'phone-list-1col'}
            data={filtered}
            numColumns={isTablet ? 2 : 1}
            columnWrapperStyle={isTablet ? styles.columnWrapper : undefined}
            keyExtractor={w => resolveWorkspaceId(w) || w.name}
            initialNumToRender={10}
            maxToRenderPerBatch={8}
            windowSize={7}
            removeClippedSubviews={Platform.OS === 'android'}
            updateCellsBatchingPeriod={40}
            contentContainerStyle={[styles.list, { paddingBottom: Math.max(insets.bottom + 84, 100) }]}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={Boolean(isLoading)}
                onRefresh={() => {
                  hapticFeedback.lightTick();
                  void Promise.allSettled([refetch(), refetchDocs(), refetchLocalFiles()]);
                }}
                tintColor={theme.colors.primary}
                colors={[theme.colors.primary]}
              />
            }
            renderItem={({ item }) => {
              const docCount = item.document_ids?.length ?? 0;
              const chunkCount = item.total_chunks || 0;

              return (
                <PressableScale
                  style={[
                    styles.card,
                    {
                      backgroundColor: theme.colors.surface,
                      borderColor: theme.dark ? 'rgba(255, 255, 255, 0.08)' : theme.colors.outlineVariant,
                      borderWidth: 1,
                      ...elevation(1, theme.colors.shadow),
                    },
                  ]}
                  onPress={() =>
                    appNav.openWorkspaceChat({
                      workspaceId: resolveWorkspaceId(item),
                      name: item.name || 'Workspace',
                      docCount,
                      chunkCount,
                    })
                  }
                  onLongPress={() => setWsActions(item)}
                  accessibilityLabel={`Open notebook ${item.name || ''}`}>

                  {/* Left Accent Binder Stripe */}
                  <View style={[styles.binderStripe, { backgroundColor: theme.colors.primary }]} />

                  <View style={styles.cardInner}>
                    {/* Top Row: Icon + Title + Menu */}
                    <View style={styles.cardTopRow}>
                      <View style={[styles.notebookIcon, { backgroundColor: 'rgba(133, 133, 255, 0.12)' }]}>
                        <Icon name="folder-outline" size={20} color={theme.colors.primary} />
                      </View>

                      <View style={styles.titleArea}>
                        <AppText weight="bold" size={16.5} numberOfLines={1} style={{ color: theme.colors.textPrimary }}>
                          {item.name || 'Untitled Workspace'}
                        </AppText>
                        <View style={styles.statsBadgeRow}>
                          <View style={[styles.statDot, { backgroundColor: docCount > 0 ? theme.colors.success : theme.colors.textTertiary }]} />
                          <AppText size={12.5} color={theme.colors.textSecondary} numberOfLines={1}>
                            {docCount} {docCount === 1 ? 'source' : 'sources'} • {chunkCount} chunks
                          </AppText>
                        </View>
                      </View>

                      <Pressable
                        onPress={() => setWsActions(item)}
                        hitSlop={12}
                        style={[styles.menuBtn, { backgroundColor: theme.colors.surfaceElevated }]}
                        accessibilityRole="button"
                        accessibilityLabel={`Options for ${item.name || 'workspace'}`}>
                        <Icon name="dots-vertical" size={18} color={theme.colors.textSecondary} />
                      </Pressable>
                    </View>

                    {/* Description preview if present */}
                    {item.description ? (
                      <AppText size={12} color={theme.colors.textSecondary} numberOfLines={2} style={styles.descText}>
                        {item.description}
                      </AppText>
                    ) : null}

                    {/* Card Action Buttons */}
                    <View style={styles.cardActionRow}>
                      <Pressable
                        onPress={() =>
                          appNav.openWorkspaceChat({
                            workspaceId: resolveWorkspaceId(item),
                            name: item.name || 'Workspace',
                            docCount,
                            chunkCount,
                          })
                        }
                        style={[styles.actionPill, { backgroundColor: 'rgba(133, 133, 255, 0.12)', borderColor: 'rgba(133, 133, 255, 0.25)' }]}>
                        <Icon name="chat-processing-outline" size={15} color={theme.colors.primary} />
                        <AppText size={13} weight="bold" color={theme.colors.primary} numberOfLines={1} style={{ marginLeft: 4 }}>
                          Chat
                        </AppText>
                      </Pressable>

                      <Pressable
                        onPress={() => {
                          hapticFeedback.lightTick();
                          appNav.openWorkspaceChat({
                            workspaceId: resolveWorkspaceId(item),
                            name: item.name || 'Workspace',
                            docCount,
                            chunkCount,
                            openStudio: true,
                          });
                        }}
                        style={[
                          styles.actionPill,
                          {
                            backgroundColor: 'rgba(167, 139, 250, 0.12)',
                            borderColor: 'rgba(167, 139, 250, 0.25)',
                          },
                        ]}>
                        <Icon name="creation" size={15} color={theme.colors.secondary} />
                        <AppText size={13} weight="bold" color={theme.colors.secondary} numberOfLines={1} style={{ marginLeft: 4 }}>
                          {isCompact ? 'Studio' : 'AI Studio'}
                        </AppText>
                      </Pressable>

                      <Pressable
                        onPress={() => openManage(item)}
                        style={[styles.actionPill, { backgroundColor: theme.colors.surfaceElevated, borderColor: theme.colors.border }]}>
                        <Icon name="file-document-multiple-outline" size={15} color={theme.colors.textSecondary} />
                        <AppText size={13} weight="medium" color={theme.colors.textSecondary} numberOfLines={1} style={{ marginLeft: 4 }}>
                          {`Sources (${docCount})`}
                        </AppText>
                      </Pressable>
                    </View>
                  </View>
                </PressableScale>
              );
            }}
          />
        )}
      </View>

      {/* Create Workspace Modal */}
      <Modal
        visible={showCreate}
        transparent
        animationType="fade"
        onRequestClose={() => {
          Keyboard.dismiss();
          setShowCreate(false);
        }}>
        <View style={[styles.modalBackdrop, { paddingBottom: Platform.OS === 'ios' ? keyboardHeight : 0 }]}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => {
              Keyboard.dismiss();
              setShowCreate(false);
            }}
          />
          <View
            style={[
              styles.sheet,
              {
                backgroundColor: theme.colors.surface,
                maxHeight: Platform.OS === 'ios'
                  ? Math.max(screenHeight - keyboardHeight - (insets.top || 24), 280)
                  : Math.max(screenHeight - (insets.top || 24) - 20, 280),
              },
            ]}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeader}>
              <View style={{ flex: 1 }}>
                <AppText variant="subtitle" weight="bold">Create Studio Notebook</AppText>
                <AppText size={12} color={theme.colors.textSecondary}>Group related documents for targeted AI answers</AppText>
              </View>
              <Pressable
                onPress={() => {
                  Keyboard.dismiss();
                  setShowCreate(false);
                }}
                hitSlop={10}
                style={[styles.sheetCloseBtn, { backgroundColor: theme.colors.surfaceContainerHigh }]}>
                <Icon name="close" size={18} color={theme.colors.textSecondary} />
              </Pressable>
            </View>

            <ScrollView
              bounces={false}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ paddingBottom: spacing.sm }}>
              <FormField
                label="Notebook Name"
                value={name}
                onChangeText={t => {
                  setName(t);
                  setCreateError(null);
                }}
                placeholder="e.g. Distributed Systems & Cloud Architecture"
                error={createError ?? undefined}
              />
              <FormField
                label="Description (Optional)"
                value={desc}
                onChangeText={setDesc}
                placeholder="Summary of research topics or course focus"
                multiline
              />
              <View style={{ marginTop: spacing.sm }}>
                <Button
                  title="Create Notebook"
                  onPress={() => void submitCreate()}
                  loading={createWs.isPending}
                />
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Manage Documents in Workspace Sheet */}
      <Modal
        visible={Boolean(manageFor)}
        transparent
        animationType="fade"
        onRequestClose={() => {
          Keyboard.dismiss();
          setManageFor(null);
        }}>
        <View style={[styles.modalBackdrop, { paddingBottom: Platform.OS === 'ios' ? keyboardHeight : 0 }]}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => {
              Keyboard.dismiss();
              setManageFor(null);
            }}
          />
          {manageFor ? (
            <View
              style={[
                styles.sheet,
                styles.sheetTall,
                {
                  backgroundColor: theme.colors.surface,
                  maxHeight: Platform.OS === 'ios'
                    ? Math.max(screenHeight - keyboardHeight - (insets.top || 24), 320)
                    : Math.max(screenHeight - (insets.top || 24) - 20, 320),
                },
              ]}>
              <View style={styles.sheetHandle} />
              <View style={styles.sheetHeader}>
                <View style={{ flex: 1 }}>
                  <AppText variant="subtitle" weight="bold">Notebook Sources</AppText>
                  <AppText size={12} color={theme.colors.textSecondary} numberOfLines={1}>
                    {manageFor.name} • {attachedIds.size} active sources (Max 50 MB / doc)
                  </AppText>
                </View>
                <Pressable onPress={() => setManageFor(null)} hitSlop={10} style={[styles.sheetCloseBtn, { backgroundColor: theme.colors.surfaceContainerHigh }]}>
                  <Icon name="close" size={18} color={theme.colors.textSecondary} />
                </Pressable>
              </View>

              <View style={styles.manageActionRow}>
                <View style={{ flex: 1 }}>
                  <SearchBar
                    value={docQuery}
                    onChangeText={setDocQuery}
                    placeholder="Filter library sources..."
                  />
                </View>
                <Pressable
                  onPress={() => void handleUploadDocToWorkspace()}
                  disabled={isUploadingDoc}
                  style={[styles.uploadDocBtn, { backgroundColor: theme.colors.primary }]}
                  accessibilityRole="button"
                  accessibilityLabel="Upload Document to Notebook">
                  {isUploadingDoc ? (
                    <ActivityIndicator size="small" color={theme.colors.onPrimary} />
                  ) : (
                    <>
                      <Icon name="cloud-upload-outline" size={16} color={theme.colors.onPrimary} />
                      <AppText size={12} weight="bold" color={theme.colors.onPrimary} style={{ marginLeft: 4 }}>
                        + Upload
                      </AppText>
                    </>
                  )}
                </Pressable>
              </View>

              {/* Document Support & Size Notice */}
              <View
                style={[
                  styles.supportNotice,
                  {
                    backgroundColor: theme.dark ? 'rgba(56, 189, 248, 0.08)' : 'rgba(56, 189, 248, 0.06)',
                    borderColor: theme.dark ? 'rgba(56, 189, 248, 0.2)' : 'rgba(56, 189, 248, 0.25)',
                  },
                ]}>
                <Icon name="file-check-outline" size={13} color={theme.colors.primary} />
                <AppText size={11} color={theme.colors.textSecondary} style={{ marginLeft: 6, flex: 1 }}>
                  Supported: <AppText size={11} weight="bold" color={theme.colors.textPrimary}>PDF, DOCX, TXT, CSV, MD</AppText> • Max: <AppText size={11} weight="bold" color={theme.colors.primary}>50 MB</AppText>
                </AppText>
              </View>

              <FlatList
                data={availableDocs}
                keyExtractor={(d, index) =>
                  d.document_id || d.id || (d as any)._id || d.original_filename || String(index)
                }
                initialNumToRender={10}
                maxToRenderPerBatch={8}
                windowSize={7}
                removeClippedSubviews={Platform.OS === 'android'}
                style={styles.docList}
                showsVerticalScrollIndicator={false}
                ListEmptyComponent={
                  <EmptyState
                    title="No available documents"
                    message={
                      docQuery
                        ? 'No document matches your search.'
                        : 'Upload documents (up to 50 MB each) above or in the Files tab to attach them to this notebook.'
                    }
                    icon="file-document-outline"
                  />
                }
                renderItem={({ item }) => {
                  const docId = String(item.document_id || item.id || (item as any)._id || '');
                  const attached = attachedIds.has(docId) || (manageId ? item.workspace_id === manageId : false);
                  const busy = busyDocId === docId;
                  const processing = item.status === 'processing' || item.status === 'uploading';
                  return (
                    <View style={[styles.docRow, { borderColor: theme.colors.outlineVariant }]}>
                      <View style={[styles.docIcon, { backgroundColor: theme.colors.surfaceContainerHigh }]}>
                        <Icon
                          name={
                            item.file_type === 'pdf'
                              ? 'file-pdf-box'
                              : item.file_type === 'docx'
                                ? 'file-word-box'
                                : 'file-document-outline'
                          }
                          size={22}
                          color={theme.colors.primary}
                        />
                      </View>
                      <View style={styles.docBody}>
                        <AppText size={13} weight="medium" numberOfLines={1}>
                          {item.original_filename || 'Untitled document'}
                        </AppText>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}>
                          {attached ? (
                            <View style={[styles.attachedBadge, { backgroundColor: `${theme.colors.primary}18` }]}>
                              <Icon name="check" size={10} color={theme.colors.primary} />
                              <AppText size={10} weight="bold" color={theme.colors.primary}>
                                Attached
                              </AppText>
                            </View>
                          ) : null}
                          <AppText size={11} color={theme.colors.textTertiary}>
                            {processing
                              ? 'Processing...'
                              : `${item.total_chunks || 0} chunks indexed`}
                          </AppText>
                        </View>
                      </View>
                      <Pressable
                        onPress={() => void toggleAttach(item, attached)}
                        disabled={busy}
                        style={[
                          styles.attachBtn,
                          attached
                            ? { backgroundColor: `${theme.colors.primary}18`, borderColor: `${theme.colors.primary}44` }
                            : { backgroundColor: theme.colors.surfaceContainerHigh, borderColor: theme.colors.outlineVariant },
                        ]}
                        accessibilityRole="button"
                        accessibilityState={{ busy, selected: attached }}
                        accessibilityLabel={
                          attached
                            ? `Remove ${item.original_filename} from notebook`
                            : `Add ${item.original_filename} to notebook`
                        }>
                        {busy ? (
                          <ActivityIndicator
                            size="small"
                            color={theme.colors.primary}
                          />
                        ) : (
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                            <Icon
                              name={attached ? 'check-circle' : 'plus'}
                              size={15}
                              color={attached ? theme.colors.primary : theme.colors.textSecondary}
                            />
                            <AppText size={11} weight="bold" color={attached ? theme.colors.primary : theme.colors.textSecondary}>
                              {attached ? 'Added' : 'Add'}
                            </AppText>
                          </View>
                        )}
                      </Pressable>
                    </View>
                  );
                }}
              />
            </View>
          ) : null}
        </View>
      </Modal>

      <ActionSheet
        visible={Boolean(wsActions)}
        onClose={() => setWsActions(null)}
        title={wsActions?.name || 'Notebook'}
        subtitle={`${wsActions?.document_ids?.length ?? 0} sources • ${wsActions?.total_chunks || 0} chunks indexed`}
        headerIcon={{
          icon: 'notebook-outline',
          color: theme.colors.primary,
          bg: theme.colors.primaryContainer,
        }}
        actions={[
          {
            key: 'open',
            icon: 'chat-processing-outline',
            iconColor: theme.colors.primary,
            iconBg: `${theme.colors.primary}18`,
            label: 'Open Notebook Chat',
            description: 'Ask questions across all attached sources',
            onPress: () => {
              const ws = wsActions;
              setWsActions(null);
              if (ws) {
                appNav.openWorkspaceChat({
                  workspaceId: resolveWorkspaceId(ws),
                  name: ws.name || 'Workspace',
                  docCount: ws.document_ids?.length ?? 0,
                  chunkCount: ws.total_chunks || 0,
                });
              }
            },
          },
          {
            key: 'studio',
            icon: 'creation',
            iconColor: '#8B5CF6',
            iconBg: 'rgba(139,92,246,0.12)',
            label: 'Open AI Studio',
            description: 'Explore grounded knowledge & document intelligence',
            onPress: () => {
              const ws = wsActions;
              setWsActions(null);
              if (ws) {
                appNav.openWorkspaceChat({
                  workspaceId: resolveWorkspaceId(ws),
                  name: ws.name || 'Workspace',
                  docCount: ws.document_ids?.length ?? 0,
                  chunkCount: ws.total_chunks || 0,
                  openStudio: true,
                });
              }
            },
          },
          {
            key: 'manage',
            icon: 'file-plus-outline',
            iconColor: '#10B981',
            iconBg: 'rgba(16,185,129,0.12)',
            label: 'Manage Sources',
            description: 'Attach or remove documents from this notebook',
            onPress: () => {
              const ws = wsActions;
              setWsActions(null);
              if (ws) {
                openManage(ws);
              }
            },
          },
          {
            key: 'delete',
            icon: 'delete-outline',
            iconColor: '#EF4444',
            iconBg: 'rgba(239,68,68,0.12)',
            label: 'Delete Notebook',
            description: 'Documents will remain safely in your library',
            destructive: true,
            onPress: () => {
              const ws = wsActions;
              setWsActions(null);
              if (ws) {
                setPendingDelete(ws);
              }
            },
          },
        ]}
      />

      <ConfirmDialog
        visible={!!pendingDelete}
        title="Delete Notebook"
        message={`Are you sure you want to delete "${pendingDelete?.name}"?`}
        destructive
        loading={deleteWs.isPending}
        onConfirm={() => {
          if (pendingDelete) void deleteWs.mutateAsync(resolveWorkspaceId(pendingDelete));
          setPendingDelete(null);
        }}
        onCancel={() => setPendingDelete(null)}
      />
    </Screen>
  );
};

export const WorkspacesScreen: React.FC = () => {
  return (
    <UI.ErrorBoundary name="WorkspacesScreen">
      <WorkspacesScreenContent />
    </UI.ErrorBoundary>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, padding: spacing.lg, width: '100%', maxWidth: 900, alignSelf: 'center' },
  flex: { flex: 1, marginTop: spacing.sm },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  drawerMenuBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    marginRight: 10,
    marginTop: 2,
    flexShrink: 0,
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
  headerAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.full,
    marginTop: 6,
    flexShrink: 0,
  },
  metaSummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: spacing.xs,
    marginBottom: spacing.xs,
  },
  metaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.full,
    borderWidth: 1,
    flexShrink: 1,
  },
  list: { paddingBottom: 40 },
  columnWrapper: {
    gap: spacing.md,
  },
  card: {
    flex: 1,
    flexDirection: 'row',
    borderRadius: radius.lg,
    borderWidth: 1,
    marginBottom: spacing.md,
    overflow: 'hidden',
  },
  binderStripe: {
    width: 5,
  },
  cardInner: {
    flex: 1,
    padding: spacing.md,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  notebookIcon: {
    width: 38,
    height: 38,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  titleArea: {
    flex: 1,
    minWidth: 0,
  },
  statsBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 2,
  },
  statDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  menuBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  descText: {
    marginTop: 8,
    lineHeight: 17,
  },
  cardActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: spacing.sm,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(128,128,128,0.15)',
  },
  actionPill: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    paddingVertical: 7,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: spacing.lg,
    paddingBottom: 36,
    maxWidth: 640,
    width: '100%',
    alignSelf: 'center',
  },
  sheetHandle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(128,128,128,0.3)',
    marginBottom: spacing.md,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  sheetCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetTall: {
    height: '75%',
  },
  docList: {
    flex: 1,
    marginTop: spacing.sm,
  },
  docRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  docIcon: {
    width: 38,
    height: 38,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  docBody: {
    flex: 1,
  },
  attachBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.full,
    borderWidth: 1,
  },
  manageActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: spacing.xs,
  },
  uploadDocBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: radius.md,
    height: 48,
  },
  attachedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
  },
  supportNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    borderRadius: radius.md,
    borderWidth: 1,
    marginTop: spacing.xs,
    marginBottom: spacing.xs,
  },
});
