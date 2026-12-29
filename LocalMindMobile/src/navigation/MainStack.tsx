/** Main stack — bottom tabs plus detail screens (chat, workspace, docs, voice, search, profile, settings). */
import React from 'react';
import {createNativeStackNavigator} from '@react-navigation/native-stack';
import {MainTabs} from './MainTabs';
import {ChatScreen} from '../screens/ChatScreen';
import {ChatsScreen} from '../screens/ChatsScreen';
import {WorkspaceChatScreen} from '../screens/WorkspaceChatScreen';
import {DocumentDetailScreen} from '../screens/DocumentDetailScreen';
import {DocumentViewerScreen} from '../screens/DocumentViewerScreen';
import {VoiceNotesScreen} from '../screens/VoiceNotesScreen';
import {SearchScreen} from '../screens/SearchScreen';
import {ProfileScreen} from '../screens/ProfileScreen';
import {ServerConnectionScreen} from '../screens/ServerConnectionScreen';
import {ResearchScreen} from '../screens/ResearchScreen';
import {SlidesScreen} from '../screens/SlidesScreen';
import {WelcomeScreen} from '../screens/WelcomeScreen';
import {OnboardingScreen} from '../screens/OnboardingScreen';
import {AdminScreen} from '../screens/AdminScreen';
import {useTheme} from '../theme/useTheme';
import {fontFamily} from '../theme/typography';
import {useSettingsStore} from '../store/settingsStore';

export type MainStackParamList = {
  MainTabs: undefined;
  Chat: {initialPrompt?: string; conversationId?: number; documentId?: string; key?: number; autoSend?: boolean; startVoice?: boolean} | undefined;
  Chats: undefined;
  WorkspaceChat: {workspaceId: string; name: string; docCount: number; chunkCount: number; initialPrompt?: string; openStudio?: boolean};
  DocumentDetail: {documentId: string; fileName?: string; status?: string; summary?: string};
  DocumentViewer: {documentId: string; fileName?: string; initialPage?: number; snippet?: string};
  VoiceNotes: undefined;
  Search: {initialQuery?: string} | undefined;
  Profile: undefined;
  ServerConnection: undefined;
  Research: undefined;
  Slides: {topic?: string; fileName?: string; documentId?: string; workspaceId?: string; flashcardMode?: boolean; contextText?: string; documentTitle?: string; id?: string; seedTopic?: string} | undefined;
  Welcome: undefined;
  Onboarding: {previewMode?: boolean} | undefined;
  Admin: undefined;
};

const Stack = createNativeStackNavigator<MainStackParamList>();

export const MainStackNavigator: React.FC = () => {
  const theme = useTheme();
  const useNewDesign = useSettingsStore(s => s.useNewDesign);

  const headerBg = useNewDesign
    ? theme.dark
      ? '#0F172A'
      : theme.colors.surface
    : theme.colors.surface;

  return (
    <Stack.Navigator
      screenOptions={{
        headerShown: true,
        animation: 'slide_from_right',
        animationDuration: 250,
        headerStyle: {backgroundColor: headerBg},
        headerTitleStyle: {fontFamily: fontFamily.semibold, fontSize: 17},
        headerTintColor: theme.colors.textPrimary,
        headerShadowVisible: false,
        headerBackTitleVisible: false,
        contentStyle: {backgroundColor: theme.colors.background},
      }}>
      <Stack.Screen name="MainTabs" component={MainTabs} options={{headerShown: false}} />
      <Stack.Screen name="Chat" component={ChatScreen} options={{headerShown: false, title: 'AI Chat'}} />
      <Stack.Screen name="Chats" component={ChatsScreen} options={{title: 'History'}} />
      <Stack.Screen name="WorkspaceChat" component={WorkspaceChatScreen} options={{headerShown: false, title: 'Workspace Chat'}} />
      <Stack.Screen name="DocumentDetail" component={DocumentDetailScreen} options={{title: 'Document'}} />
      <Stack.Screen name="DocumentViewer" component={DocumentViewerScreen} options={{title: 'Document Viewer'}} />
      <Stack.Screen name="VoiceNotes" component={VoiceNotesScreen} options={{headerShown: false, title: 'Voice AI'}} />
      <Stack.Screen name="Search" component={SearchScreen} options={{headerShown: false, title: 'Search'}} />
      <Stack.Screen name="Profile" component={ProfileScreen} options={{headerShown: false, title: 'Profile'}} />
      <Stack.Screen name="ServerConnection" component={ServerConnectionScreen} options={{headerShown: false, title: 'Server Settings'}} />
      <Stack.Screen name="Research" component={ResearchScreen} options={{headerShown: false, title: 'Deep Research'}} />
      <Stack.Screen name="Slides" component={SlidesScreen} options={{headerShown: false, title: 'AI Slides'}} />
      <Stack.Screen name="Welcome" component={WelcomeScreen} options={{headerShown: false, title: 'Welcome'}} />
      <Stack.Screen name="Onboarding" component={OnboardingScreen} options={{headerShown: false, title: 'Feature Tour'}} />
      <Stack.Screen name="Admin" component={AdminScreen} options={{headerShown: false, title: 'Admin & Diagnostics'}} />
    </Stack.Navigator>
  );
};
