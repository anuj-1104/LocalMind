/**
 * In-App Document Viewer Screen — 100% In-App Document Viewing (No Browser Redirect).
 * Renders the authenticated document stream directly inside the app using WebView.
 * URL: http://10.0.2.2:8000/api/documentApi/{id}/view?token={jwtToken}
 */
import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import Clipboard from '@react-native-clipboard/clipboard';
import {useRoute} from '@react-navigation/native';
import type {RouteProp} from '@react-navigation/native';
import {WebView} from 'react-native-webview';
import Pdf from 'react-native-pdf';
import RNFS from 'react-native-fs';
import {Screen} from '../components/Screen';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {AppText} from '../components/AppText';
import {Icon} from '../components/Icon';
import {LoadingView} from '../components/States';
import {Button} from '../components/Button';
import {ConfirmDialog} from '../components/Misc';
import {DocumentApi} from '../api';
import {toUserFacingError} from '../api/client';
import {SecureStorage} from '../services/secureStorage';
import {FileRepository} from '../services/localDb';
import {showLocalNotification, showToast} from '../services/notificationService';
import {useAppNavigation} from '../hooks/useAppNavigation';
import {useTheme} from '../theme/useTheme';
import {spacing, radius, elevation} from '../theme/spacing';
import {getFileTypeInfo} from '../utils/fileIcons';
import * as UI from '../components/ui';
import {useSettingsStore} from '../store/settingsStore';
import type {MainStackParamList} from '../navigation/MainStack';

type Route = RouteProp<MainStackParamList, 'DocumentViewer'>;

export const DocumentViewerScreen: React.FC = () => {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const useNewDesign = useSettingsStore(s => s.useNewDesign);
  const appNav = useAppNavigation();
  const route = useRoute<Route>();
  const {documentId, fileName, initialPage, snippet} = route.params ?? {};

  const PressableComp = useNewDesign ? UI.PressableScale : Pressable;

  const webViewRef = useRef<any>(null);
  const [fileUrl, setFileUrl] = useState<string>('');
  const [token, setToken] = useState<string | null>(null);
  const [previewPath, setPreviewPath] = useState<string | null>(null);
  const [textContent, setTextContent] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [webLoading, setWebLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);
  const [showDownloadDialog, setShowDownloadDialog] = useState(false);

  // Deep-linking to referenced page and excerpt state
  const [currentPage, setCurrentPage] = useState<number>(initialPage && initialPage > 0 ? initialPage : 1);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [showSnippet, setShowSnippet] = useState<boolean>(Boolean(snippet));

  const typeInfo = getFileTypeInfo(fileName || 'document.pdf');
  const ext = typeInfo.extension;
  const isTextType = ['txt', 'md', 'csv', 'json', 'js', 'ts', 'py', 'cpp', 'c', 'xml', 'log'].includes(ext);
  const isPdfType = ext === 'pdf';
  const isImageType = ['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(ext);
  const canPreviewLocally = isTextType || isPdfType || isImageType;

  const initPreview = useCallback(async () => {
    if (!documentId) return;
    setLoading(true);
    setError(null);
    try {
      const jwt = await SecureStorage.getAccessToken();
      setToken(jwt);
      // Server stream URL (used for Office docs + copy-link).
      try {
        const viewUrl = await DocumentApi.getViewUrl(documentId);
        setFileUrl(viewUrl);
      } catch {}

      if (canPreviewLocally) {
        // 1. Prefer an already-present local copy.
        let localPath: string | null = null;
        try {
          const local = await FileRepository.getByBackendOrLocalId(documentId);
          if (local?.filePath && (await RNFS.exists(local.filePath))) {
            localPath = local.filePath;
          }
        } catch {}
        // 2. Otherwise fetch a private preview copy into the app cache.
        if (!localPath) {
          try {
            localPath = await DocumentApi.downloadToCache(documentId, fileName || `document.${ext || 'pdf'}`);
          } catch {}
        }
        if (localPath) {
          setPreviewPath(localPath);
          if (isTextType) {
            try {
              setTextContent(await RNFS.readFile(localPath, 'utf8'));
            } catch {
              setTextContent('Could not read the text file.');
            }
          }
        } else {
          setError('Could not fetch the document for preview. Check your connection or try downloading it.');
        }
      }
    } catch (e) {
      setError(toUserFacingError(e));
    } finally {
      setLoading(false);
    }
  }, [documentId, fileName, ext, canPreviewLocally, isTextType]);

  useEffect(() => {
    void initPreview();
  }, [initPreview]);

  const requestDownload = () => {
    if (!documentId) return;
    setShowDownloadDialog(true);
  };

  const confirmDownload = async () => {
    setShowDownloadDialog(false);
    if (!documentId) return;
    setIsDownloading(true);
    try {
      await DocumentApi.downloadFile(documentId, fileName || `document.${ext || 'pdf'}`);
    } catch (e) {
      showLocalNotification('Download Error', toUserFacingError(e), 'ERROR');
    } finally {
      setIsDownloading(false);
    }
  };

  const handleCopyLink = () => {
    if (!fileUrl) return;
    try {
      Clipboard.setString(fileUrl);
      showToast('Authenticated document URL copied.');
    } catch {}
  };

  const reloadWebView = () => {
    if (webViewRef.current?.reload) {
      webViewRef.current.reload();
    } else {
      void initPreview();
    }
  };

  return (
    <UI.ErrorBoundary name="DocumentViewerScreen">
    <Screen style={{backgroundColor: theme.colors.background}}>
      {/* Top Navigation & Controls Header */}
      <View
        style={[
          styles.topBar,
          {backgroundColor: theme.colors.surface, borderColor: theme.colors.outline},
        ]}>
        <View style={styles.topBarLeft}>
          <View style={[styles.miniTypeBox, {backgroundColor: typeInfo.bgColor}]}>
            <Icon name={typeInfo.icon} size={18} color={typeInfo.color} />
          </View>
          <View style={{flex: 1, marginLeft: 8}}>
            <AppText weight="bold" size={14} numberOfLines={1} style={{color: theme.colors.textPrimary}}>
              {fileName || 'Document Viewer'}
            </AppText>
            <AppText size={11} color={theme.colors.textSecondary} numberOfLines={1}>
              {typeInfo.label}
              {isPdfType && totalPages > 1 ? ` • Page ${currentPage} of ${totalPages}` : ' • In-App Document Viewer'}
              {initialPage && initialPage > 0 ? ` (Source p. ${initialPage})` : ''}
            </AppText>
          </View>
        </View>

        {/* Right Tools: Refresh, Copy URL, Download */}
        <View style={styles.topBarTools}>
          <PressableComp onPress={reloadWebView} hitSlop={6} style={styles.toolBtn}>
            <Icon name="refresh" size={20} color={theme.colors.textSecondary} />
          </PressableComp>

          <PressableComp onPress={handleCopyLink} hitSlop={6} style={styles.toolBtn}>
            <Icon name="content-copy" size={18} color={theme.colors.textSecondary} />
          </PressableComp>

          <PressableComp
            onPress={requestDownload}
            disabled={isDownloading}
            hitSlop={6}
            accessibilityLabel="Download document"
            style={styles.toolBtn}>
            {isDownloading ? (
              <ActivityIndicator size="small" color={theme.colors.primary} />
            ) : (
              <Icon name="download-outline" size={20} color={theme.colors.textSecondary} />
            )}
          </PressableComp>
        </View>
      </View>

      {/* Main Document Viewer (In-App) */}
      {loading ? (
        <LoadingView />
      ) : error ? (
        <View style={styles.centerBox}>
          <Icon name="alert-circle-outline" size={44} color={theme.colors.error} />
          <AppText color={theme.colors.error} size={14} style={{marginTop: 8}}>
            {error}
          </AppText>
          <Button title="Retry Loading" variant="tonal" onPress={() => void initPreview()} style={{marginTop: 16}} />
        </View>
      ) : isPdfType && (previewPath || fileUrl) ? (
        <View style={[styles.viewerContainer, {marginBottom: 54 + Math.max(insets.bottom, spacing.md)}]}>
          <Pdf
            source={
              previewPath
                ? { uri: previewPath.startsWith('file://') ? previewPath : `file://${previewPath}`, cache: true }
                : { uri: fileUrl, headers: token ? { Authorization: `Bearer ${token}` } : undefined, cache: true }
            }
            page={currentPage}
            style={[
              styles.pdf,
              {
                backgroundColor: theme.colors.background,
              },
            ]}
            trustAllCerts={false}
            enablePaging={false}
            horizontal={false}
            enableAnnotationRendering={true}
            onLoadComplete={(numberOfPages: number) => {
              setWebLoading(false);
              setTotalPages(numberOfPages);
            }}
            onPageChanged={(page: number, numberOfPages: number) => {
              setCurrentPage(page);
              setTotalPages(numberOfPages);
            }}
            onError={(e: any) => {
              setWebLoading(false);
              setError(`Could not render the PDF: ${e?.message || String(e)}`);
            }}
          />
          {webLoading ? (
            <View style={[styles.loadingBar, {backgroundColor: theme.colors.surfaceContainerHigh}]}>
              <ActivityIndicator size="small" color={theme.colors.primary} />
              <AppText size={11} color={theme.colors.primary} style={{marginLeft: 8}}>
                Rendering PDF...
              </AppText>
            </View>
          ) : null}
        </View>
      ) : previewPath && isTextType ? (
        <ScrollView
          style={[styles.viewerContainer, {marginBottom: 54 + Math.max(insets.bottom, spacing.md)}]}
          contentContainerStyle={[styles.textContainer, {paddingBottom: Math.max(insets.bottom + 80, 100)}]}>
          <AppText size={14} style={styles.textPreview}>
            {textContent || 'Loading text content...'}
          </AppText>
        </ScrollView>
      ) : previewPath && isImageType ? (
        <View style={[styles.viewerContainer, {marginBottom: 54 + Math.max(insets.bottom, spacing.md)}]}>
          <Image
            source={{uri: previewPath}}
            style={styles.imagePreview}
            resizeMode="contain"
            onLoadEnd={() => setWebLoading(false)}
          />
        </View>
      ) : fileUrl ? (
        <View style={[styles.viewerContainer, {marginBottom: 54 + Math.max(insets.bottom, spacing.md)}]}>
          <WebView
            ref={webViewRef}
            source={{
              uri: fileUrl,
              headers: token ? {Authorization: `Bearer ${token}`} : undefined,
            }}
            style={styles.webview}
            originWhitelist={['*']}
            allowFileAccess
            allowUniversalAccessFromFileURLs
            javaScriptEnabled
            domStorageEnabled
            scalesPageToFit
            startInLoadingState
            onLoadStart={() => setWebLoading(true)}
            onLoadEnd={() => setWebLoading(false)}
            renderLoading={() => (
              <View style={styles.webLoadingOverlay}>
                <ActivityIndicator size="large" color={theme.colors.primary} />
                <AppText size={13} color={theme.colors.textSecondary} style={{marginTop: 10}}>
                  Loading document stream...
                </AppText>
              </View>
            )}
            renderError={(_errorDomain?: string, _errorCode?: number, errorDesc?: string) => (
              <View style={styles.centerBox}>
                <Icon name="file-alert-outline" size={44} color={theme.colors.error} />
                <AppText weight="bold" size={14} color={theme.colors.textPrimary} style={{marginTop: 8}}>
                  Could not display preview
                </AppText>
                <AppText size={12} color={theme.colors.textSecondary} align="center" style={{marginTop: 4}}>
                  {errorDesc || 'Unable to stream this file type.'}
                </AppText>
                <Button
                  title="Download File"
                  variant="primary"
                  onPress={requestDownload}
                  style={{marginTop: 16}}
                />
              </View>
            )}
          />

          {webLoading ? (
            <View style={[styles.loadingBar, {backgroundColor: theme.colors.surfaceContainerHigh}]}>
              <ActivityIndicator size="small" color={theme.colors.primary} />
              <AppText size={11} color={theme.colors.primary} style={{marginLeft: 8}}>
                Streaming document...
              </AppText>
            </View>
          ) : null}
        </View>
      ) : (
        <View style={styles.centerBox}>
          <Icon name="file-question-outline" size={44} color={theme.colors.textTertiary} />
          <AppText color={theme.colors.textSecondary} size={14} style={{marginTop: 8}}>
            No document preview available.
          </AppText>
          <Button title="Download File" variant="primary" onPress={requestDownload} style={{marginTop: 16}} />
        </View>
      )}

      {/* Floating Referenced Excerpt Card (Collapsible) */}
      {snippet ? (
        <View
          style={[
            styles.snippetFloatingCard,
            {
              backgroundColor: theme.colors.surfaceElevated,
              borderColor: theme.colors.primary,
              bottom: 64 + Math.max(insets.bottom, spacing.md),
              ...elevation(3, theme.colors.shadow),
            },
          ]}>
          <Pressable
            onPress={() => setShowSnippet(prev => !prev)}
            hitSlop={8}
            style={styles.snippetHeaderPressable}>
            <View style={styles.snippetTitleGroup}>
              <Icon name="bookmark-check" size={16} color={theme.colors.primary} />
              <AppText size={12} weight="bold" color={theme.colors.primary} style={{marginLeft: 6}}>
                {initialPage ? `Referenced on Page ${initialPage}` : 'Referenced Excerpt'}
              </AppText>
            </View>
            <View style={styles.snippetHeaderRight}>
              <AppText size={11} color={theme.colors.textSecondary}>
                {showSnippet ? 'Hide excerpt' : 'View excerpt'}
              </AppText>
              <Icon
                name={showSnippet ? 'chevron-down' : 'chevron-up'}
                size={16}
                color={theme.colors.textSecondary}
                style={{marginLeft: 3}}
              />
            </View>
          </Pressable>
          {showSnippet && (
            <ScrollView style={{maxHeight: 110}} showsVerticalScrollIndicator={true}>
              <AppText size={12} color={theme.colors.textPrimary} style={{lineHeight: 18, marginTop: 6}}>
                "{snippet.trim()}"
              </AppText>
            </ScrollView>
          )}
        </View>
      ) : null}

      {/* Floating Bottom AI Action Bar */}
      <View
        style={[
          styles.bottomBar,
          {
            backgroundColor: theme.colors.surface,
            borderColor: theme.colors.outline,
            paddingBottom: Math.max(insets.bottom, spacing.md),
            ...elevation(3, theme.colors.shadow),
          },
        ]}>
        <PressableComp
          onPress={() => {
            if (documentId) {
              appNav.openDocumentDetail({
                documentId,
                fileName,
              });
            }
          }}
          style={[styles.detailBtn, {borderColor: theme.colors.outlineVariant}]}>
          <Icon name="text-box-search-outline" size={17} color={theme.colors.textPrimary} />
          <AppText weight="medium" size={13} style={{marginLeft: 6}}>
            Read Details
          </AppText>
        </PressableComp>

        <PressableComp
          onPress={() => {
            if (documentId) {
              appNav.openChat('', documentId);
            }
          }}
          style={[styles.askAiFab, {backgroundColor: theme.colors.primary}]}>
          <Icon name="chat-processing-outline" size={18} color="#FFFFFF" />
          <AppText weight="bold" size={13} color="#FFFFFF" style={{marginLeft: 8}}>
            ✦ Ask AI
          </AppText>
        </PressableComp>
      </View>

      {/* Download confirmation — never downloads without the user's explicit "Yes". */}
      <ConfirmDialog
        visible={showDownloadDialog}
        title="Download Document?"
        message={`Save "${fileName || 'document'}" to your device's Downloads folder?`}
        confirmLabel="Download"
        cancelLabel="Cancel"
        loading={isDownloading}
        onConfirm={() => void confirmDownload()}
        onCancel={() => setShowDownloadDialog(false)}
      />
    </Screen>
    </UI.ErrorBoundary>
  );
};

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  topBarLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  miniTypeBox: {
    width: 32,
    height: 32,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topBarTools: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  toolBtn: {
    padding: 7,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  viewerContainer: {
    flex: 1,
  },
  webview: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  pdf: {
    flex: 1,
    width: '100%',
    height: '100%',
  },
  textContainer: {
    padding: spacing.lg,
    paddingBottom: 96,
  },
  textPreview: {
    lineHeight: 22,
  },
  imagePreview: {
    flex: 1,
    width: '100%',
  },
  webLoadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.05)',
  },
  loadingBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    marginBottom: 70,
  },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    padding: spacing.md,
    borderTopWidth: 1,
    flexDirection: 'row',
    gap: 10,
  },
  detailBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: radius.full,
    borderWidth: 1,
  },
  askAiFab: {
    flex: 1.2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: radius.full,
  },
  snippetFloatingCard: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1.5,
    paddingHorizontal: 12,
    paddingVertical: 10,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.18,
    shadowRadius: 4,
  },
  snippetHeaderPressable: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  snippetTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  snippetHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
});
