import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DocumentViewerScreen } from '../src/screens/DocumentViewerScreen';
import { DocumentDetailScreen } from '../src/screens/DocumentDetailScreen';
import { ChatScreen } from '../src/screens/ChatScreen';
import { ChatsScreen } from '../src/screens/ChatsScreen';
import { WorkspaceChatScreen } from '../src/screens/WorkspaceChatScreen';
import { SearchScreen } from '../src/screens/SearchScreen';
import { SlidesScreen } from '../src/screens/SlidesScreen';
import { ProfileScreen } from '../src/screens/ProfileScreen';
import { AdminScreen } from '../src/screens/AdminScreen';
import { ErrorBoundary } from '../src/components/ui/ErrorBoundary';
import { ConversationRepository, ChatRepository } from '../src/services/localDb';
import { DEFAULT_USER_ID } from '../src/constants/storage';
import { useSettingsStore } from '../src/store/settingsStore';

// Mock navigation
const mockNavigate = jest.fn();
const mockGoBack = jest.fn();
let mockRouteParams: any = {};

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({
    navigate: mockNavigate,
    goBack: mockGoBack,
    canGoBack: jest.fn(() => true),
    openDrawer: jest.fn(),
    getParent: () => ({
      navigate: mockNavigate,
      getParent: () => ({ navigate: mockNavigate }),
      getState: () => ({ type: 'stack' }),
    }),
  }),
  useRoute: () => ({ params: mockRouteParams }),
  useFocusEffect: (cb: any) => require('react').useEffect(cb, [cb]),
}));

// Mock toast context
jest.mock('../src/context/ToastContext', () => ({
  useToast: () => ({
    show: jest.fn(),
    success: jest.fn(),
    error: jest.fn(),
    warning: jest.fn(),
    info: jest.fn(),
  }),
}));

// Mock AppData hooks
jest.mock('../src/hooks/useAppData', () => ({
  useMe: () => ({ data: { id: '1', name: 'Test User', email: 'test@localmind.ai' }, isLoading: false }),
  useLocalUser: () => ({ data: { id: 1, name: 'Test User', email: 'test@localmind.ai', avatarPath: null }, isLoading: false }),
  useLocalFiles: () => ({ data: [], isLoading: false, refetch: jest.fn() }),
  useLocalConversations: () => ({ data: [], isLoading: false }),
  useWorkspaces: () => ({ data: [{ id: 'ws_1', name: 'General', description: 'Test', document_count: 0, chunk_count: 0 }], isLoading: false, refetch: jest.fn() }),
  useCreateWorkspace: () => ({ mutate: jest.fn(), mutateAsync: jest.fn() }),
  useDeleteWorkspace: () => ({ mutate: jest.fn(), mutateAsync: jest.fn() }),
  useTasks: () => ({ data: [], isLoading: false }),
  useCreateTask: () => ({ mutate: jest.fn(), mutateAsync: jest.fn() }),
  useUpdateTask: () => ({ mutate: jest.fn(), mutateAsync: jest.fn() }),
  useDocuments: () => ({ data: [], refetch: jest.fn() }),
  useWorkspaceDocuments: () => ({ data: [], isLoading: false, refetch: jest.fn() }),
  useAttachWorkspaceDocument: () => ({ mutateAsync: jest.fn(), isPending: false }),
  useDetachWorkspaceDocument: () => ({ mutateAsync: jest.fn(), isPending: false }),
  useHealthProbe: () => ({ data: { latencyMs: 42 }, isLoading: false }),
  DEFAULT_USER_ID: 1,
}));

// Mock Admin hooks
jest.mock('../src/hooks/useAdminData', () => ({
  useModels: () => ({
    data: { installed_models: [{ name: 'qwen2.5:1.5b', parameter_size: '1.5B', quantization_level: 'Q4_K_M', size_gb: 1.2 }] },
    isLoading: false,
  }),
  useDiagnostics: () => ({
    data: {
      overall_status: 'healthy',
      subsystems: [{ name: 'Ollama LLM', status: 'healthy', latency_ms: 12 }],
    },
    isLoading: false,
    isError: false,
    refetch: jest.fn(),
  }),
  useSnapshots: () => ({
    data: [{ snapshot_id: 'snap_01', total_documents: 5, vector_chunks: 25 }],
    isLoading: false,
  }),
  useCreateSnapshot: () => ({ mutate: jest.fn(), mutateAsync: jest.fn(), isPending: false }),
  usePullModel: () => ({ mutate: jest.fn(), mutateAsync: jest.fn(), isPending: false }),
  useOptimizeVectorIndex: () => ({ mutate: jest.fn(), mutateAsync: jest.fn(), isPending: false }),
}));

const mountedTrees: any[] = [];

const renderWithClient = (ui: React.ReactElement) => {
  const qc = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        refetchInterval: false,
        gcTime: Infinity,
        staleTime: Infinity,
      },
    },
  });
  let tree: any;
  act(() => {
    tree = renderer.create(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
  });
  mountedTrees.push(tree);
  return tree;
};

describe('Cross-Testing Crash Resilience & Edge Case Tests', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockRouteParams = {};
    act(() => {
      useSettingsStore.setState({
        probeServerConnection: jest.fn(() => Promise.resolve('connected')),
      });
    });
  });

  afterEach(() => {
    act(() => {
      jest.runOnlyPendingTimers();
      mountedTrees.splice(0).forEach(t => {
        try {
          t.unmount();
        } catch {}
      });
    });
    jest.useRealTimers();
  });

  describe('1. Route Parameter Edge Cases (Null, Undefined, Boundary Values)', () => {
    it('DocumentViewerScreen survives completely empty route params', () => {
      mockRouteParams = {};
      const tree = renderWithClient(<DocumentViewerScreen />);
      expect(tree.toJSON()).toBeTruthy();
    });

    it('DocumentViewerScreen survives extreme initialPage and long snippet', () => {
      mockRouteParams = {
        documentId: 'doc_123',
        fileName: 'sample_annual_report.pdf',
        initialPage: 999999,
        snippet: 'A'.repeat(5000),
      };
      const tree = renderWithClient(<DocumentViewerScreen />);
      expect(tree.toJSON()).toBeTruthy();
    });

    it('DocumentDetailScreen survives missing documentId and unanalyzed status', () => {
      mockRouteParams = {
        documentId: '',
        fileName: undefined,
        status: 'CORRUPTED_OR_UNKNOWN',
      };
      const tree = renderWithClient(<DocumentDetailScreen />);
      expect(tree.toJSON()).toBeTruthy();
    });

    it('ChatScreen survives negative conversationId and special character initialPrompt', () => {
      mockRouteParams = {
        conversationId: -42,
        initialPrompt: '<script>alert("test")</script> & 特殊文字 🚀 100% #$@',
        autoSend: false,
      };
      const tree = renderWithClient(<ChatScreen />);
      expect(tree.toJSON()).toBeTruthy();
    });

    it('WorkspaceChatScreen survives docCount=0 and chunkCount=0', () => {
      mockRouteParams = {
        workspaceId: 'ws_empty',
        name: 'Empty Test Space',
        docCount: 0,
        chunkCount: 0,
        openStudio: true,
      };
      const tree = renderWithClient(<WorkspaceChatScreen />);
      expect(tree.toJSON()).toBeTruthy();
    });

    it('SearchScreen survives special character queries without regex crash', () => {
      mockRouteParams = {
        initialQuery: '[.*+?^${}()|[\\]\\]\\\\',
      };
      const tree = renderWithClient(<SearchScreen />);
      expect(tree.toJSON()).toBeTruthy();
    });

    it('SlidesScreen survives missing seedTopic and empty context', () => {
      mockRouteParams = {
        topic: undefined,
        contextText: undefined,
        flashcardMode: true,
      };
      const tree = renderWithClient(<SlidesScreen />);
      expect(tree.toJSON()).toBeTruthy();
    });
  });

  describe('2. ErrorBoundary Graceful Catch & Non-Crash Verification', () => {
    it('ErrorBoundary catches child error and renders fallback recovery UI without app crash', () => {
      const BombChild = () => {
        throw new Error('Simulated runtime exception inside screen tree');
      };

      // Silence console.error for expected caught error
      const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

      let tree: any;
      act(() => {
        tree = renderer.create(
          <ErrorBoundary name="CrashTestBoundary">
            <BombChild />
          </ErrorBoundary>,
        );
      });

      expect(tree.toJSON()).toBeTruthy();
      const stringified = JSON.stringify(tree.toJSON());
      expect(stringified).toContain('Something interrupted this view');

      consoleErrorSpy.mockRestore();
    });
  });

  describe('3. Local Data Persistence & Sovereign Archive Operations', () => {
    it('ChatsScreen handles local storage operations without throwing', async () => {
      await act(async () => {
        const convId = await ConversationRepository.insert({
          userId: DEFAULT_USER_ID,
          title: 'Resilience Test Chat',
          timestamp: Date.now(),
        });
        await ChatRepository.insertMessage({
          conversationId: convId,
          userId: DEFAULT_USER_ID,
          message: 'Hello Resilience',
          isUser: true,
          timestamp: Date.now(),
        });
        const tree = renderWithClient(<ChatsScreen />);
        expect(tree.toJSON()).toBeTruthy();
      });
    });

    it('ProfileScreen renders with Sovereign Archive and Biometric Shield without crashing', () => {
      const tree = renderWithClient(<ProfileScreen />);
      expect(tree.toJSON()).toBeTruthy();
    });

    it('AdminScreen renders diagnostics without crashing', () => {
      const tree = renderWithClient(<AdminScreen />);
      expect(tree.toJSON()).toBeTruthy();
    });
  });
});
