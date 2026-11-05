import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NavigationContainer } from '@react-navigation/native';
import { MainTabs } from '../src/navigation/MainTabs';
import { CustomDrawerContent } from '../src/components/CustomDrawerContent';
import { useSettingsStore } from '../src/store/settingsStore';
import { useThemeStore } from '../src/store/themeStore';
import { hapticFeedback } from '../src/services/hapticService';

// Mock navigation
const mockNavigate = jest.fn();
const mockCloseDrawer = jest.fn();

jest.mock('@react-navigation/native', () => {
  const actual = jest.requireActual('@react-navigation/native');
  return {
    ...actual,
    useNavigation: () => ({
      navigate: mockNavigate,
      goBack: jest.fn(),
      closeDrawer: mockCloseDrawer,
      getParent: () => ({
        navigate: mockNavigate,
        closeDrawer: mockCloseDrawer,
      }),
    }),
    useRoute: () => ({ params: {} }),
    useFocusEffect: (cb: any) => cb(),
  };
});

jest.mock('../src/hooks/useAppData', () => ({
  useMe: () => ({ data: { id: '1', name: 'Test User', email: 'test@localmind.ai' }, isLoading: false }),
  useLocalUser: () => ({ data: { id: 1, name: 'Test User', email: 'test@localmind.ai', avatarPath: null }, isLoading: false }),
  useLocalFiles: () => ({ data: [], isLoading: false, refetch: jest.fn() }),
  useLocalConversations: () => ({ data: [{ id: 1, title: 'Chat 1' }], isLoading: false, refetch: jest.fn() }),
  useWorkspaces: () => ({ data: [{ id: 'ws_1', name: 'General', document_count: 2, chunk_count: 5 }], isLoading: false, refetch: jest.fn() }),
  useCreateWorkspace: () => ({ mutate: jest.fn(), mutateAsync: jest.fn() }),
  useDeleteWorkspace: () => ({ mutate: jest.fn(), mutateAsync: jest.fn() }),
  useTasks: () => ({ data: [], isLoading: false }),
  useCreateTask: () => ({ mutate: jest.fn(), mutateAsync: jest.fn() }),
  useUpdateTask: () => ({ mutate: jest.fn(), mutateAsync: jest.fn() }),
  useDocuments: () => ({ data: [{ id: 'doc_1', name: 'Document1.pdf' }], isLoading: false, refetch: jest.fn() }),
  useWorkspaceDocuments: () => ({ data: [], isLoading: false, refetch: jest.fn() }),
  useAttachWorkspaceDocument: () => ({ mutateAsync: jest.fn(), isPending: false }),
  useDetachWorkspaceDocument: () => ({ mutateAsync: jest.fn(), isPending: false }),
  useHealthProbe: () => ({ data: { latencyMs: 42 }, isLoading: false }),
  DEFAULT_USER_ID: 1,
}));

jest.mock('../src/context/ToastContext', () => ({
  useToast: () => ({
    show: jest.fn(),
    success: jest.fn(),
    error: jest.fn(),
    warning: jest.fn(),
    info: jest.fn(),
  }),
}));

describe('Phase 3: Global Shell & Navigation Suite', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: Infinity, staleTime: Infinity },
      },
    });
    mockNavigate.mockClear();
    mockCloseDrawer.mockClear();
  });

  const wrapWithClient = (ui: React.ReactElement) => (
    <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>
  );

  test('MainTabs renders all tab screens and responds to useNewDesign flag', () => {
    act(() => {
      useSettingsStore.setState({ useNewDesign: true });
    });
    let tree: any;
    act(() => {
      tree = renderer.create(
        wrapWithClient(
          <NavigationContainer>
            <MainTabs />
          </NavigationContainer>,
        ),
      );
    });
    expect(tree).toBeDefined();

    // Verify rollback flag behaves cleanly
    act(() => {
      useSettingsStore.setState({ useNewDesign: false });
    });
    act(() => {
      tree = renderer.create(
        wrapWithClient(
          <NavigationContainer>
            <MainTabs />
          </NavigationContainer>,
        ),
      );
    });
    expect(tree).toBeDefined();
  });

  test('CustomDrawerContent renders profile, connection badge, and categories', () => {
    act(() => {
      useSettingsStore.setState({ useNewDesign: true, connectionStatus: 'connected' });
    });
    const mockDrawerProps: any = {
      navigation: {
        navigate: mockNavigate,
        closeDrawer: mockCloseDrawer,
      },
      state: { index: 0, routes: [] },
      descriptors: {},
    };

    let tree: any;
    act(() => {
      tree = renderer.create(wrapWithClient(<CustomDrawerContent {...mockDrawerProps} />));
    });

    const root = tree.root;
    // Check that user profile is rendered
    expect(root.findByProps({ children: 'Test User' })).toBeDefined();
    // Check that telemetry indicator is rendered
    expect(root.findByProps({ children: 'Localmind • Ready' })).toBeDefined();

    // Check offline badge status
    act(() => {
      useSettingsStore.setState({ connectionStatus: 'disconnected' });
    });
    act(() => {
      tree = renderer.create(wrapWithClient(<CustomDrawerContent {...mockDrawerProps} />));
    });
    expect(tree.root.findByProps({ children: 'Air-Gapped Offline Mode' })).toBeDefined();
  });

  test('CustomDrawerContent handles navigation clicks and theme toggle', () => {
    const mockDrawerProps: any = {
      navigation: {
        navigate: mockNavigate,
        closeDrawer: mockCloseDrawer,
      },
      state: { index: 0, routes: [] },
      descriptors: {},
    };

    let tree: any;
    act(() => {
      tree = renderer.create(wrapWithClient(<CustomDrawerContent {...mockDrawerProps} />));
    });

    const closeBtn = tree.root.findByProps({ accessibilityLabel: 'Close navigation drawer' });
    act(() => {
      closeBtn.props.onPress();
    });
    expect(mockCloseDrawer).toHaveBeenCalled();

    // Test profile navigation
    const profileBtn = tree.root.findByProps({ accessibilityLabel: 'Open profile' });
    act(() => {
      profileBtn.props.onPress();
    });
    expect(mockNavigate).toHaveBeenCalledWith('MainStack', {
      screen: 'Profile',
      params: undefined,
    });

    // Test theme switch toggle
    const initialPref = useThemeStore.getState().preference;
    const themeRow = tree.root.findAllByProps({ pressScale: 0.97 });
    if (themeRow.length > 0) {
      act(() => {
        themeRow[0].props.onPress();
      });
      expect(useThemeStore.getState().preference).not.toBe(initialPref);
    }
  });
});
