/** Auth flow navigator (Welcome → Login / Register / Server Connection). */
import React from 'react';
import {createNativeStackNavigator} from '@react-navigation/native-stack';
import {OnboardingScreen} from '../screens/OnboardingScreen';
import {WelcomeScreen} from '../screens/WelcomeScreen';
import {LoginScreen} from '../screens/LoginScreen';
import {RegisterScreen} from '../screens/RegisterScreen';
import {ServerConnectionScreen} from '../screens/ServerConnectionScreen';
import {useSettingsStore} from '../store/settingsStore';
import {useTheme} from '../theme/useTheme';
import type {AuthStackParamList} from './types';

const Stack = createNativeStackNavigator<AuthStackParamList>();

export const AuthNavigator: React.FC = () => {
  const hasCompletedOnboarding = useSettingsStore(s => s.hasCompletedOnboarding);
  const theme = useTheme();

  return (
    <Stack.Navigator
      initialRouteName={hasCompletedOnboarding ? 'Welcome' : 'Onboarding'}
      screenOptions={{
        headerShown: false,
        animation: 'slide_from_right',
        animationDuration: 250,
        contentStyle: { backgroundColor: theme.dark ? '#12101E' : theme.colors.background },
      }}>
      <Stack.Screen name="Onboarding" component={OnboardingScreen} />
      <Stack.Screen name="Welcome" component={WelcomeScreen} />
      <Stack.Screen name="Login" component={LoginScreen} />
      <Stack.Screen name="Register" component={RegisterScreen} />
      <Stack.Screen name="ServerConnection" component={ServerConnectionScreen} />
    </Stack.Navigator>
  );
};
