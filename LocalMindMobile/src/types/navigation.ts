import type {NavigatorScreenParams} from '@react-navigation/native';

export type RootStackParamList = {
  Splash: undefined;
  Auth: NavigatorScreenParams<AuthStackParamList> | undefined;
  Main: NavigatorScreenParams<MainDrawerParamList> | undefined;
};

export type AuthStackParamList = {
  Onboarding: undefined;
  Welcome: undefined;
  Login: undefined;
  Register: undefined;
  ServerConnection: {onSaved?: boolean} | undefined;
};

export type MainDrawerParamList = {
  MainStack: undefined;
  MainTabs?: NavigatorScreenParams<MainTabParamList> | undefined;
  Profile: undefined;
  ServerConnection: {onSaved?: boolean} | undefined;
  Research: undefined;
};

export type MainTabParamList = {
  Home: undefined;
  Workspaces: undefined;
  Chat: {initialPrompt?: string; conversationId?: number} | undefined;
  Files: undefined;
};

export type RootScreensParamList = {
  ChatScreen: {initialPrompt?: string; conversationId?: number; documentId?: string} | undefined;
  WorkspaceChat: {workspaceId: string; name: string; docCount: number; chunkCount: number; initialPrompt?: string; openStudio?: boolean};
  DocumentDetail: {documentId: string; fileName?: string; status?: string; summary?: string};
  DocumentViewer: {documentId: string; fileName?: string; initialPage?: number; snippet?: string};
  VoiceNotes: undefined;
  Search: {initialQuery?: string} | undefined;
};
