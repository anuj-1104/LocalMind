import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HomeScreen } from '../src/screens/HomeScreen';
import { WorkspacesScreen } from '../src/screens/WorkspacesScreen';
import { ServerConnectionScreen } from '../src/screens/ServerConnectionScreen';
import { LoginScreen } from '../src/screens/LoginScreen';
import { RegisterScreen } from '../src/screens/RegisterScreen';
import { SplashScreen } from '../src/screens/SplashScreen';
import { WelcomeScreen } from '../src/screens/WelcomeScreen';
import { OnboardingScreen } from '../src/screens/OnboardingScreen';
import { ChatScreen } from '../src/screens/ChatScreen';
import { ChatsScreen } from '../src/screens/ChatsScreen';
import { WorkspaceChatScreen } from '../src/screens/WorkspaceChatScreen';
import { FilesScreen } from '../src/screens/FilesScreen';
import { DocumentDetailScreen } from '../src/screens/DocumentDetailScreen';
import { DocumentViewerScreen } from '../src/screens/DocumentViewerScreen';
import { VoiceNotesScreen } from '../src/screens/VoiceNotesScreen';
import { SearchScreen } from '../src/screens/SearchScreen';
import { SlidesScreen } from '../src/screens/SlidesScreen';
import { ResearchScreen } from '../src/screens/ResearchScreen';
import { ProfileScreen } from '../src/screens/ProfileScreen';
import { AdminScreen } from '../src/screens/AdminScreen';
import { useSettingsStore } from '../src/store/settingsStore';


// Mock navigation
const mockNavigate = jest.fn();
const mockGoBack = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({
    navigate: mockNavigate,
    goBack: mockGoBack,
    canGoBack: jest.fn(() => false),
    openDrawer: jest.fn(),
    getParent: () => ({
      navigate: mockNavigate,
      getParent: () => ({ navigate: mockNavigate }),
    }),
  }),
  useRoute: () => ({ params: {} }),
  useFocusEffect: (cb: any) => require('react').useEffect(cb, [cb]),
}));

// Mock toast context (avoids importing Providers -> @react-native-community/netinfo native module)
jest.mock('../src/context/ToastContext', () => ({
  useToast: () => ({
    show: jest.fn(),
    success: jest.fn(),
    error: jest.fn(),
    warning: jest.fn(),
    info: jest.fn(),
  }),
}));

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

describe('Screen Feature Render Tests', () => {
  beforeEach(() => {
    jest.useFakeTimers();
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

  it('renders SplashScreen without crashing', () => {
    const tree = renderWithClient(<SplashScreen />);
    expect(tree.toJSON()).toBeTruthy();
  });

  it('renders LoginScreen without crashing', () => {
    const tree = renderWithClient(
      <LoginScreen navigation={{ navigate: mockNavigate } as any} route={{} as any} />,
    );
    expect(tree.toJSON()).toBeTruthy();
  });

  it('renders RegisterScreen without crashing', () => {
    const tree = renderWithClient(
      <RegisterScreen navigation={{ navigate: mockNavigate } as any} route={{} as any} />,
    );
    expect(tree.toJSON()).toBeTruthy();
  });

  it('renders ServerConnectionScreen without crashing', () => {
    const tree = renderWithClient(
      <ServerConnectionScreen navigation={{ goBack: mockGoBack } as any} route={{} as any} />,
    );
    expect(tree.toJSON()).toBeTruthy();
  });

  it('renders WelcomeScreen without crashing', () => {
    const tree = renderWithClient(
      <WelcomeScreen navigation={{ navigate: mockNavigate } as any} route={{} as any} />,
    );
    expect(tree.toJSON()).toBeTruthy();
  });

  it('renders OnboardingScreen without crashing', () => {
    const tree = renderWithClient(
      <OnboardingScreen navigation={{ replace: mockNavigate } as any} route={{} as any} />,
    );
    expect(tree.toJSON()).toBeTruthy();
  });

  it('renders HomeScreen without crashing', () => {
    const tree = renderWithClient(<HomeScreen />);
    expect(tree.toJSON()).toBeTruthy();
  });

  it('renders WorkspacesScreen without crashing', () => {
    const tree = renderWithClient(<WorkspacesScreen />);
    expect(tree.toJSON()).toBeTruthy();
  });

  it('renders ChatsScreen without crashing', () => {
    const tree = renderWithClient(<ChatsScreen />);
    expect(tree.toJSON()).toBeTruthy();
  });

  it('renders ChatScreen without crashing', () => {
    const tree = renderWithClient(<ChatScreen />);
    expect(tree.toJSON()).toBeTruthy();
  });

  it('renders WorkspaceChatScreen without crashing', () => {
    const tree = renderWithClient(<WorkspaceChatScreen />);
    expect(tree.toJSON()).toBeTruthy();
  });

  it('renders FilesScreen without crashing', () => {
    const tree = renderWithClient(<FilesScreen />);
    expect(tree.toJSON()).toBeTruthy();
  });

  it('renders DocumentDetailScreen without crashing', () => {
    const tree = renderWithClient(<DocumentDetailScreen />);
    expect(tree.toJSON()).toBeTruthy();
  });

  it('renders DocumentViewerScreen without crashing', () => {
    const tree = renderWithClient(<DocumentViewerScreen />);
    expect(tree.toJSON()).toBeTruthy();
  });

  it('renders VoiceNotesScreen without crashing', () => {
    const tree = renderWithClient(<VoiceNotesScreen />);
    expect(tree.toJSON()).toBeTruthy();
  });

  it('renders SearchScreen without crashing', () => {
    const tree = renderWithClient(<SearchScreen />);
    expect(tree.toJSON()).toBeTruthy();
  });

  it('renders SlidesScreen without crashing', () => {
    const tree = renderWithClient(<SlidesScreen />);
    expect(tree.toJSON()).toBeTruthy();
  });

  it('renders ResearchScreen without crashing', () => {
    const tree = renderWithClient(<ResearchScreen />);
    expect(tree.toJSON()).toBeTruthy();
  });

  it('renders ProfileScreen without crashing', () => {
    const tree = renderWithClient(<ProfileScreen />);
    expect(tree.toJSON()).toBeTruthy();
  });

  it('renders AdminScreen without crashing', () => {
    const tree = renderWithClient(<AdminScreen />);
    expect(tree.toJSON()).toBeTruthy();
  });
});
