module.exports = {
  preset: 'react-native',
  setupFiles: ['./jest.setup.js'],
  transformIgnorePatterns: [
    'node_modules/(?!(react-native|@react-native|react-native-vector-icons|react-native-svg|@react-navigation|@notifee|react-native-keychain|react-native-tts|@react-native-voice|react-native-document-picker|@react-native-community/geolocation|react-native-sse|react-native-gesture-handler|react-native-screens|react-native-safe-area-context|react-native-reanimated|react-native-linear-gradient|react-native-pdf|react-native-blob-util|@react-native-clipboard|zustand)/)',
  ],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  testPathIgnorePatterns: ['/node_modules/', '/android/', '/ios/'],
};
