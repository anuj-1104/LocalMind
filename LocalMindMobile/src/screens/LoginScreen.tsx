/**
 * LoginScreen — Modern, NotebookLM & Spotify fluid aesthetic.
 * Clean, minimal paper card with subtle borders, focused inputs,
 * live server status pill, and instant credential validation.
 */
import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AppText } from '../components/AppText';
import { Icon } from '../components/Icon';
import { Button } from '../components/Button';
import { FormField } from '../components/FormField';
import { Divider } from '../components/Divider';
import { useTheme } from '../theme/useTheme';
import { radius, spacing, elevation } from '../theme/spacing';
import { useResponsive } from '../utils/responsive';
import { AuthApi } from '../api';
import { toUserFacingError } from '../api/client';
import { useAuthStore } from '../store/authStore';
import { useSettingsStore } from '../store/settingsStore';
import { validateLogin, firstError } from '../utils/validators';
import { hapticFeedback } from '../services/hapticService';
import type { AuthStackParamList } from '../navigation/types';

type Props = NativeStackScreenProps<AuthStackParamList, 'Login'>;

export const LoginScreen: React.FC<Props> = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const { colors, dark } = useTheme();
  const { contentMaxWidth } = useResponsive();
  const setSession = useAuthStore(s => s.setSession);
  const serverUrl = useSettingsStore(s => s.serverUrl);
  const connectionStatus = useSettingsStore(s => s.connectionStatus);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [formErr, setFormErr] = useState<string | null>(null);

  const displayHost = (serverUrl || '').replace(/^https?:\/\//, '').replace(/\/$/, '');

  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(24)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, { toValue: 1, duration: 500, useNativeDriver: true }),
      Animated.timing(slideAnim, { toValue: 0, duration: 500, useNativeDriver: true }),
    ]).start();

    if (useSettingsStore.getState().connectionStatus !== 'connected') {
      void useSettingsStore.getState().probeServerConnection();
    }
  }, [fadeAnim, slideAnim]);

  const submit = async () => {
    const errs = validateLogin(email, password);
    setErrors(errs);
    const first = firstError(errs);
    if (first) {
      setFormErr(first);
      return;
    }
    setLoading(true);
    setFormErr(null);
    try {
      const res = await AuthApi.login(email.trim(), password);
      await setSession(res);
    } catch (e) {
      const errMsg = toUserFacingError(e);
      setFormErr(errMsg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={[styles.bg, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}>
        <ScrollView
          contentContainerStyle={[
            styles.scroll,
            {
              paddingTop: Math.max(insets.top + 12, 36),
              paddingBottom: Math.max(insets.bottom + 20, 28),
            },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>

          {/* Top Bar with Back button & Server Connection Status */}
          <View style={[styles.topBar, { maxWidth: contentMaxWidth }]}>
            <Pressable
              onPress={() => navigation.navigate('Welcome')}
              style={styles.backBtn}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel="Go back to welcome">
              <Icon name="arrow-left" size={20} color={colors.textSecondary} />
            </Pressable>

            <Pressable
              onPress={() => navigation.navigate('ServerConnection')}
              style={[
                styles.serverBadge,
                {
                  backgroundColor: colors.surfaceVariant,
                  borderColor: colors.outlineVariant,
                },
              ]}
              accessibilityRole="button"
              accessibilityLabel={`Server status: ${connectionStatus}`}>
              <View
                style={[
                  styles.statusDot,
                  {
                    backgroundColor:
                      connectionStatus === 'connected' ? colors.success : colors.warning,
                  },
                ]}
              />
              <AppText
                size={11}
                weight="bold"
                color={colors.textSecondary}
                numberOfLines={1}
                style={{ maxWidth: 170 }}>
                {displayHost || 'Server IP'}
              </AppText>
              <Icon
                name="cog-outline"
                size={14}
                color={colors.textTertiary}
                style={{ marginLeft: 4 }}
              />
            </Pressable>
          </View>

          {/* Main Login Card */}
          <Animated.View
            style={[
              styles.card,
              elevation(2, colors.shadow),
              {
                opacity: fadeAnim,
                transform: [{ translateY: slideAnim }],
                backgroundColor: colors.surface,
                borderColor: colors.outlineVariant,
                maxWidth: contentMaxWidth,
              },
            ]}>

            {/* Brand Header */}
            <View style={styles.brandRow}>
              <Image
                source={require('../assets/app_logo.png')}
                style={{ width: 44, height: 44, tintColor: colors.textPrimary }}
                resizeMode="contain"
              />
              <View style={{ marginLeft: 12 }}>
                <AppText variant="h2" weight="bold" color={colors.textPrimary}>
                  Localmind
                </AppText>
                <AppText variant="caption" color={colors.textSecondary}>
                  Private Server AI Assistant
                </AppText>
              </View>
            </View>

            <Divider spacing={16} />

            {/* Error banner with direct Server Settings link */}
            {formErr ? (
              <View
                style={[
                  styles.errBox,
                  {
                    backgroundColor: dark
                      ? 'rgba(239, 68, 68, 0.15)'
                      : colors.errorContainer,
                    borderColor: colors.error,
                  },
                ]}>
                <Icon
                  name="alert-circle-outline"
                  size={18}
                  color={colors.error}
                  style={{ marginRight: 8, marginTop: 1 }}
                />
                <View style={{ flex: 1 }}>
                  <AppText size={13} color={colors.error} style={{ lineHeight: 18 }}>
                    {formErr}
                  </AppText>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Configure server IP connection"
                    onPress={() => navigation.navigate('ServerConnection')}
                    style={styles.changeServerLink}>
                    <Icon
                      name="server-network"
                      size={13}
                      color={colors.primary}
                      style={{ marginRight: 4 }}
                    />
                    <AppText size={12} weight="bold" color={colors.primary}>
                      Configure Server IP ({displayHost})
                    </AppText>
                  </Pressable>
                </View>
              </View>
            ) : null}

            {/* Form Fields */}
            <FormField
              label="Email Address"
              leftIcon="email-outline"
              value={email}
              onChangeText={t => {
                setEmail(t);
                setFormErr(null);
              }}
              placeholder="name@example.com"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              error={errors.email}
              isValid={/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())}
              containerStyle={{ marginBottom: spacing.md }}
            />

            <FormField
              label="Password"
              leftIcon="lock-outline"
              value={password}
              onChangeText={t => {
                setPassword(t);
                setFormErr(null);
              }}
              placeholder="••••••••"
              isPassword
              error={errors.password}
              isValid={password.length >= 8}
              containerStyle={{ marginBottom: spacing.lg }}
            />

            {/* Submit Button */}
            <Button
              title="Sign In"
              variant="primary"
              size="lg"
              loading={loading}
              onPress={() => {
                hapticFeedback.lightTick();
                void submit();
              }}
              style={styles.primaryBtn}
            />

            <Divider label="OR" spacing={16} />

            {/* Footer Sign Up Link */}
            <View style={styles.footer}>
              <AppText size={13} color={colors.textSecondary}>
                Don't have an account?{' '}
              </AppText>
              <Pressable
                onPress={() => navigation.navigate('Register')}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Navigate to sign up">
                <AppText size={13} weight="bold" color={colors.primary}>
                  Sign Up
                </AppText>
              </Pressable>
            </View>
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
};

const styles = StyleSheet.create({
  bg: {
    flex: 1,
  },
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: spacing.lg,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
    width: '100%',
    alignSelf: 'center',
  },
  backBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  serverBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 6,
  },
  card: {
    borderRadius: radius.xl,
    borderWidth: 1,
    padding: spacing.xl,
    width: '100%',
    alignSelf: 'center',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  errBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    marginBottom: spacing.md,
  },
  changeServerLink: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
  },
  primaryBtn: {
    width: '100%',
    marginTop: spacing.xs,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: spacing.xs,
  },
});
