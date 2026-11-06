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
import { useSettingsStore } from '../src/store/settingsStore';


// Mock navigation
const mockNavigate = jest.fn();
const mockGoBack = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({
    navigate: mockNavigate,
    goBack: mockGoBack,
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
});
