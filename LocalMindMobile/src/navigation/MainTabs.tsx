/**
 * Bottom tab navigator (Home / Workspaces / AI Chat / Documents).
 * Modern Material 3 & NotebookLM design with:
 * - Dynamic bottom safe-area insets for Android gesture bar and iOS Home Indicator
 * - Active pill indicator behind focused tab icon
 * - Crisp typography without Android font clipping
 * - Tactile haptic feedback on tab selection
 * - Platform-safe keyboard hiding
 */
import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme/useTheme';
import { fontFamily } from '../theme/typography';
import { Icon, type IconName } from '../components/Icon';
import { AppText } from '../components/AppText';
import { hapticFeedback } from '../services/hapticService';
import { HomeScreen } from '../screens/HomeScreen';
import { WorkspacesScreen } from '../screens/WorkspacesScreen';
import { ChatScreen } from '../screens/ChatScreen';
import { FilesScreen } from '../screens/FilesScreen';
import type { MainTabParamList } from './types';

const Tab = createBottomTabNavigator<MainTabParamList>();

const ICONS: Record<keyof MainTabParamList, [IconName, IconName]> = {
  Home: ['home-outline', 'home'],
  Workspaces: ['folder-multiple-outline', 'folder-multiple'],
  Chat: ['robot-outline', 'robot'],
  Files: ['file-document-outline', 'file-document'],
};

const TAB_TITLES: Record<keyof MainTabParamList, string> = {
  Home: 'Home',
  Workspaces: 'Workspaces',
  Chat: 'AI Chat',
  Files: 'Documents',
};

export const MainTabs: React.FC = () => {
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  // Dynamically adapt height for Android 3-button/gesture bar and iOS Home indicator
  const bottomPadding = insets.bottom > 0 ? insets.bottom : (Platform.OS === 'android' ? 6 : 12);
  const tabHeight = 60 + bottomPadding;

  return (
    <Tab.Navigator
      sceneContainerStyle={{
        backgroundColor: theme.colors.background,
      }}
      screenOptions={{
        headerShown: false,
        tabBarHideOnKeyboard: Platform.OS === 'android',
        tabBarActiveTintColor: theme.colors.primary,
        tabBarInactiveTintColor: theme.colors.textSecondary,
        tabBarStyle: [
          styles.tabBar,
          {
            backgroundColor: theme.dark ? '#11121C' : '#FFFFFF',
            height: tabHeight + 2,
            paddingBottom: bottomPadding,
            borderTopColor: theme.dark ? 'rgba(255, 255, 255, 0.08)' : '#E2E8F0',
            borderTopWidth: 1,
            shadowColor: '#000',
            shadowOffset: { width: 0, height: -3 },
            shadowOpacity: theme.dark ? 0.35 : 0.06,
            shadowRadius: 8,
            elevation: 8,
          },
        ],
        tabBarLabelStyle: styles.label,
        tabBarItemStyle: styles.tabItem,
      }}>
      {(Object.keys(ICONS) as Array<keyof MainTabParamList>).map(name => (
        <Tab.Screen
          key={name}
          name={name}
          component={
            name === 'Home'
              ? HomeScreen
              : name === 'Workspaces'
                ? WorkspacesScreen
                : name === 'Chat'
                  ? ChatScreen
                  : FilesScreen
          }
          listeners={{
            tabPress: () => {
              hapticFeedback.lightTick();
            },
          }}
          options={{
            title: TAB_TITLES[name],
            tabBarAccessibilityLabel: `${TAB_TITLES[name]} tab`,
            tabBarIcon: ({ focused }) => {
              const [inactiveIcon, activeIcon] = ICONS[name];
              const iconName = focused ? activeIcon : inactiveIcon;
              return (
                <View
                  style={[
                    styles.iconPill,
                    focused && {
                      backgroundColor: theme.dark ? 'rgba(133, 133, 255, 0.16)' : theme.colors.primaryContainer,
                    },
                  ]}>
                  <Icon
                    name={iconName}
                    size={22}
                    color={focused ? theme.colors.primary : theme.colors.textSecondary}
                  />
                </View>
              );
            },
            tabBarLabel: ({ focused }) => (
              <AppText
                size={12} numberOfLines={1}
                weight={focused ? 'bold' : 'medium'}
                color={focused ? theme.colors.primary : theme.colors.textSecondary}
                style={{ marginTop: -1 }}>
                {TAB_TITLES[name]}
              </AppText>
            ),
          }}
        />
      ))}
    </Tab.Navigator>
  );
};

const styles = StyleSheet.create({
  tabBar: {
    paddingTop: 4,
    borderTopWidth: 1,
  },
  tabItem: {
    paddingVertical: 2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  iconPill: {
    width: 52,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  label: {
    fontSize: 12.5,
    fontFamily: fontFamily.medium,
    includeFontPadding: false,
    marginTop: -1,
  },
});
