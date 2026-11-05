import React from 'react';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { createDrawerNavigator } from '@react-navigation/drawer';
import { MainStackNavigator } from './MainStack';
import { useTheme } from '../theme/useTheme';
import { CustomDrawerContent } from '../components/CustomDrawerContent';
import { useSettingsStore } from '../store/settingsStore';
import type { MainDrawerParamList } from './types';

const Drawer = createDrawerNavigator<MainDrawerParamList>();

export const MainDrawer: React.FC = () => {
  const theme = useTheme();
  const useNewDesign = useSettingsStore(s => s.useNewDesign);

  const drawerBg = useNewDesign
    ? theme.dark
      ? '#0E0F18'
      : '#FFFFFF'
    : theme.colors.surface;

  return (
    <Drawer.Navigator
      drawerContent={props => <CustomDrawerContent {...props} />}
      screenOptions={{
        headerShown: false,
        swipeEnabled: true,
        swipeEdgeWidth: 80,
        overlayColor: theme.dark ? 'rgba(0, 0, 0, 0.72)' : 'rgba(15, 23, 42, 0.45)',
        drawerActiveTintColor: theme.colors.primary,
        drawerInactiveTintColor: theme.colors.onSurfaceVariant,
        drawerStyle: {
          backgroundColor: drawerBg,
          width: 320,
          borderTopRightRadius: useNewDesign ? 24 : 20,
          borderBottomRightRadius: useNewDesign ? 24 : 20,
          borderRightWidth: useNewDesign ? 1 : 0,
          borderColor: useNewDesign ? theme.colors.borderSubtle : 'transparent',
        },
        drawerType: 'front',
        sceneContainerStyle: {
          backgroundColor: theme.colors.background,
        },
      }}>
      <Drawer.Screen
        name="MainStack"
        component={MainStackNavigator}
        options={{
          title: 'Localmind',
          headerShown: false,
          drawerIcon: ({ color, size }) => <MaterialCommunityIcons name="home" size={size} color={color} />,
        }}
      />
    </Drawer.Navigator>
  );
};
