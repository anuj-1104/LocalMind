
/**
 * Typed helpers for navigating to MainStack detail screens and Drawer screens
 * from anywhere (tabs/Home/Files/etc.). Wraps @react-navigation useNavigation
 * with getParent() traversal so nested screens can push above the tabs.
 */
import { DrawerActions, useNavigation } from '@react-navigation/native';

interface WorkspaceChatParams {
  workspaceId: string;
  name: string;
  docCount: number;
  chunkCount: number;
  initialPrompt?: string;
  openStudio?: boolean;
}

interface DocumentDetailParams {
  documentId: string;
  fileName?: string;
  status?: string;
  summary?: string;
}

export function useAppNavigation() {
  const navigation = useNavigation<any>();

  // Safely navigate across nested navigators by finding the navigator that owns `screen`.
  const safeNavigate = (screen: string, params?: any) => {
    const parent = typeof navigation?.getParent === 'function' ? navigation.getParent() : undefined;
    const grandparent = typeof parent?.getParent === 'function' ? parent.getParent() : undefined;
    const candidates = [navigation, parent, grandparent].filter(Boolean);

    for (const nav of candidates) {
      const state = typeof nav?.getState === 'function' ? nav.getState() : undefined;
      const routeNames: string[] | undefined = state?.routeNames;
      if (Array.isArray(routeNames) && routeNames.includes(screen) && typeof nav?.navigate === 'function') {
        nav.navigate(screen, params);
        return;
      }
    }

    if (parent?.navigate) {
      try {
        parent.navigate(screen, params);
        return;
      } catch {}
    }
    try {
      navigation.navigate(screen, params);
    } catch {
      const stack = parent ?? navigation;
      stack?.navigate?.(screen, params);
    }
  };

  const stack: any = (typeof navigation?.getParent === 'function' ? navigation.getParent() : undefined) ?? navigation;
  const root: any = (typeof stack?.getParent === 'function' ? stack.getParent() : undefined) ?? stack;

  return {
    /** Push the full-screen AI Chat with an optional initial prompt, auto-send, or voice start. */
    openChat: (
      initialPrompt?: string,
      documentId?: string,
      conversationId?: number,
      autoSend?: boolean,
      startVoice?: boolean,
    ) =>
      safeNavigate('Chat', { initialPrompt, documentId, conversationId, autoSend, startVoice, key: Date.now() }),
    openChats: () => safeNavigate('Chats'),
    openFiles: () => safeNavigate('Files'),
    openVoiceNotes: () => safeNavigate('VoiceNotes'),
    openSearch: (initialQuery?: string) => safeNavigate('Search', { initialQuery }),
    openDocumentDetail: (params: DocumentDetailParams) => safeNavigate('DocumentDetail', params),
    openDocumentViewer: (params: { documentId: string; fileName?: string; initialPage?: number; snippet?: string }) =>
      safeNavigate('DocumentViewer', params),
    openWorkspaceChat: (params: WorkspaceChatParams) => safeNavigate('WorkspaceChat', params),

    openProfile: () => safeNavigate('Profile'),
    openResearch: () => safeNavigate('Research'),
    openServerSettings: () => safeNavigate('ServerConnection'),
    openWelcome: () => safeNavigate('Welcome'),
    openSlides: (params?: { topic?: string; fileName?: string; documentId?: string; workspaceId?: string; flashcardMode?: boolean; contextText?: string; documentTitle?: string; id?: string; seedTopic?: string }) =>
      safeNavigate('Slides', params),

    openDrawer: () => {
      try {
        navigation.dispatch(DrawerActions.openDrawer());
      } catch {
        try {
          if (root?.openDrawer) root.openDrawer();
          else if (stack?.openDrawer) stack.openDrawer();
          else if (navigation?.openDrawer) navigation.openDrawer();
        } catch { }
      }
    },
    toggleDrawer: () => {
      try {
        navigation.dispatch(DrawerActions.toggleDrawer());
      } catch {
        try {
          if (root?.toggleDrawer) root.toggleDrawer();
          else if (stack?.toggleDrawer) stack.toggleDrawer();
          else if (navigation?.toggleDrawer) navigation.toggleDrawer();
        } catch { }
      }
    },

    goBack: (): boolean => {
      if (typeof navigation?.canGoBack === 'function' && navigation.canGoBack()) {
        navigation.goBack();
        return true;
      }
      if (typeof stack?.canGoBack === 'function' && stack.canGoBack()) {
        stack.goBack();
        return true;
      }
      return false;
    },
  };
}
