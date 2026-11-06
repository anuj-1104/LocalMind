// Jest setup for React Native + native module mocks.
import { Animated } from 'react-native';
import mockAsyncStorage from '@react-native-async-storage/async-storage/jest/async-storage-mock';

// Prevent infinite timer recursion during Jest test execution of looped animations
Animated.loop = jest.fn(() => ({
  start: jest.fn(),
  stop: jest.fn(),
  reset: jest.fn(),
}));

jest.mock('react-native/Libraries/Animated/animations/TimingAnimation', () => {
  return class TimingAnimation {
    start(fromValue, onUpdate, onEnd) {
      if (typeof onUpdate === 'function') {onUpdate(1);}
      if (typeof onEnd === 'function') {
        setTimeout(() => onEnd({finished: true}), 0);
      }
    }
    stop() {}
  };
});

jest.mock('@react-native-async-storage/async-storage', () => mockAsyncStorage);

jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  default: jest.fn(() => 'dark'),
}));

jest.mock('react-native/Libraries/Components/AccessibilityInfo/AccessibilityInfo', () => ({
  isReduceMotionEnabled: jest.fn(() => Promise.resolve(false)),
  isScreenReaderEnabled: jest.fn(() => Promise.resolve(false)),
  addEventListener: jest.fn(() => ({ remove: jest.fn() })),
}));


require('react-native-gesture-handler/jestSetup');

jest.mock('react-native-reanimated', () =>
  require('react-native-reanimated/mock'),
);

jest.mock('react-native-vector-icons/MaterialCommunityIcons', () => 'Icon');

jest.mock('react-native-vector-icons/MaterialIcons', () => 'Icon');

// Stateful keychain mock: mirrors real react-native-keychain semantics
// (setGenericPassword → true, getGenericPassword → false when the service is
// empty, resetGenericPassword → true), so persistence round-trips work in tests.
jest.mock('react-native-keychain', () => {
  const store = new Map();
  return {
    setGenericPassword: jest.fn((username, password, options) => {
      store.set(options?.service ?? 'default', {username, password});
      return Promise.resolve(true);
    }),
    getGenericPassword: jest.fn(options =>
      Promise.resolve(store.get(options?.service ?? 'default') ?? false),
    ),
    resetGenericPassword: jest.fn(options => {
      store.delete(options?.service ?? 'default');
      return Promise.resolve(true);
    }),
  };
});

jest.mock('@react-native-clipboard/clipboard', () => ({
  setString: jest.fn(() => Promise.resolve(true)),
  getString: jest.fn(() => Promise.resolve('')),
}));

jest.mock('@notifee/react-native', () => ({
  requestPermission: jest.fn(() => Promise.resolve({authorizationStatus: 1})),
  createChannel: jest.fn(() => Promise.resolve('id')),
  displayNotification: jest.fn(() => Promise.resolve('id')),
  AndroidImportance: {HIGH: 4},
}));

jest.mock('react-native-tts', () => ({
  getInitStatus: jest.fn(() => Promise.resolve('success')),
  setDefaultLanguage: jest.fn(() => Promise.resolve()),
  setDefaultVoice: jest.fn(() => Promise.resolve()),
  setDefaultPitch: jest.fn(() => Promise.resolve()),
  setDefaultRate: jest.fn(() => Promise.resolve()),
  voices: jest.fn(() => Promise.resolve([])),
  speak: jest.fn(),
  stop: jest.fn(() => Promise.resolve()),
  addEventListener: jest.fn(() => ({remove: jest.fn()})),
  removeEventListener: jest.fn(),
}));

jest.mock('react-native-fs', () => ({
  DocumentDirectoryPath: '/mock/documents',
  DownloadDirectoryPath: '/mock/downloads',
  CachesDirectoryPath: '/mock/caches',
  mkdir: jest.fn(() => Promise.resolve()),
  copyFile: jest.fn(() => Promise.resolve()),
  exists: jest.fn(() => Promise.resolve(true)),
  unlink: jest.fn(() => Promise.resolve()),
  downloadFile: jest.fn(() => ({
    promise: Promise.resolve({statusCode: 200, bytesWritten: 1024}),
  })),
}));

jest.mock('react-native-webview', () => {
  const React = require('react');
  const {View} = require('react-native');
  return {
    WebView: (props: any) => React.createElement(View, props),
  };
});

jest.mock('react-native-pdf', () => {
  const React = require('react');
  const {View} = require('react-native');
  return (props: any) => React.createElement(View, props);
});

jest.mock('react-native-linear-gradient', () => {
  const React = require('react');
  const {View} = require('react-native');
  return {
    __esModule: true,
    default: (props: any) => React.createElement(View, props),
  };
});

jest.mock('react-native-document-picker', () => ({
  pick: jest.fn(() => Promise.resolve([])),
  pickSingle: jest.fn(() => Promise.resolve(null)),
  types: {
    allFiles: '*/*',
    pdf: 'application/pdf',
    plainText: 'text/plain',
  },
  isCancel: jest.fn(() => false),
}));

jest.mock('@react-native-community/netinfo', () => ({
  addEventListener: jest.fn(() => jest.fn()),
  fetch: jest.fn(() =>
    Promise.resolve({
      isConnected: true,
      isInternetReachable: true,
      type: 'wifi',
      details: { isConnectionExpensive: false },
    }),
  ),
  useNetInfo: jest.fn(() => ({
    isConnected: true,
    isInternetReachable: true,
    type: 'wifi',
    details: { isConnectionExpensive: false },
  })),
  refresh: jest.fn(() => Promise.resolve()),
}));

jest.mock('react-native-safe-area-context', () => {
  const React = require('react');
  const inset = { top: 0, right: 0, bottom: 0, left: 0 };
  const SafeAreaInsetsContext = React.createContext(inset);
  return {
    SafeAreaProvider: ({ children }: any) => children,
    SafeAreaConsumer: ({ children }: any) => children(inset),
    SafeAreaInsetsContext,
    SafeAreaView: ({ children }: any) => children,
    useSafeAreaInsets: () => inset,
    useSafeAreaFrame: () => ({ x: 0, y: 0, width: 390, height: 844 }),
    initialWindowMetrics: { insets: inset, frame: { x: 0, y: 0, width: 390, height: 844 } },
  };
});

jest.mock('@react-native-voice/voice', () => ({
  onSpeechStart: jest.fn(),
  onSpeechRecognized: jest.fn(),
  onSpeechEnd: jest.fn(),
  onSpeechError: jest.fn(),
  onSpeechResults: jest.fn(),
  onSpeechPartialResults: jest.fn(),
  start: jest.fn(() => Promise.resolve()),
  stop: jest.fn(() => Promise.resolve()),
  cancel: jest.fn(() => Promise.resolve()),
  destroy: jest.fn(() => Promise.resolve()),
  removeAllListeners: jest.fn(),
  isAvailable: jest.fn(() => Promise.resolve(true)),
  isRecognizing: jest.fn(() => Promise.resolve(false)),
}));





