/**
 * RegisterScreen — Modern, NotebookLM & Spotify fluid aesthetic.
 * Clean, minimal paper card with subtle borders, focused inputs,
 * live server status pill, vector BrandEmblem, and instant field validation.
 */
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AppText } from '../components/AppText';
import { Icon } from '../components/Icon';
import { FormField } from '../components/FormField';
import { ErrorBoundary } from '../components/ui/ErrorBoundary';
import { Input } from '../components/ui/Input';
import { PressableScale } from '../components/ui/PressableScale';
import { Divider } from '../components/Divider';
import { BrandEmblem } from '../components/BrandEmblem';
import { useTheme } from '../theme/useTheme';
import { radius, spacing, elevation } from '../theme/spacing';
import { useResponsive } from '../utils/responsive';
import { AuthApi } from '../api';
import { toUserFacingError } from '../api/client';
import { validateRegister, firstError } from '../utils/validators';
import { useAuthStore } from '../store/authStore';
import { useSettingsStore } from '../store/settingsStore';
import { hapticFeedback } from '../services/hapticService';
import type { AuthStackParamList } from '../navigation/types';

type Props = NativeStackScreenProps<AuthStackParamList, 'Register'>;

export const RegisterScreen: React.FC<Props> = props => (
  <ErrorBoundary name="RegisterScreen">
    <RegisterScreenInner {...props} />
  </ErrorBoundary>
);

const RegisterScreenInner: React.FC<Props> = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const { colors, dark } = useTheme();
  const { contentMaxWidth } = useResponsive();
  const setSession = useAuthStore(s => s.setSession);
  const serverUrl = useSettingsStore(s => s.serverUrl);
  const connectionStatus = useSettingsStore(s => s.connectionStatus);
  const useNewDesign = useSettingsStore(s => s.useNewDesign);

  const displayHost = (serverUrl || '').replace(/^https?:\/\//, '').replace(/\/$/, '');

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [formErr, setFormErr] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(24)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, { toValue: 1, duration: 500, useNativeDriver: true }),
      Animated.timing(slideAnim, { toValue: 0, duration: 500, useNativeDriver: true }),
    ]).start();
  }, [fadeAnim, slideAnim]);

  const submit = async () => {
    const errs = validateRegister(name, email, password);
    setErrors(errs);
    const first = firstError(errs);
    if (first) {
      setFormErr(first);
      return;
    }
    setLoading(true);
    setFormErr(null);
    try {
      const res = await AuthApi.register(name.trim(), email.trim(), password);
      setSuccess(true);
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
              accessibilityRole="button"
              accessibilityLabel={`Server status: ${connectionStatus}`}
              onPress={() => navigation.navigate('ServerConnection')}
              style={[
                styles.serverBadge,
                {
                  backgroundColor: colors.surfaceVariant,
                  borderColor: colors.outlineVariant,
                },
              ]}>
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

          {/* Main Register Card */}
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

            {/* Brand Header using Vector BrandEmblem */}
            <BrandEmblem
              size="md"
              showText
              subtitle="Join LocalMind AI today"
              glow
            />

            <Divider spacing={16} />

            {/* Success */}
            {success && (
              <View
                style={[
                  styles.infoBox,
                  {
                    backgroundColor: colors.successContainer,
                    borderColor: colors.success,
                  },
                ]}>
                <Icon
                  name="check-circle-outline"
                  size={18}
                  color={colors.success}
                  style={{ marginRight: 6 }}
                />
                <AppText size={13} color={colors.success} style={{ flex: 1 }}>
                  Account created! Redirecting…
                </AppText>
              </View>
            )}

            {/* Error box with direct Server Settings link */}
            {formErr && !success ? (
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
            {useNewDesign ? (
              <>
                <Input
                  label="Full Name"
                  leftIcon="account-outline"
                  value={name}
                  onChangeText={t => {
                    setName(t);
                    setErrors(e => ({ ...e, name: '' }));
                  }}
                  placeholder="Jane Doe"
                  autoCapitalize="words"
                  autoCorrect={false}
                  error={errors.name}
                  clearable
                  containerStyle={{ marginBottom: spacing.md }}
                />
                <Input
                  label="Email Address"
                  leftIcon="email-outline"
                  value={email}
                  onChangeText={t => {
                    setEmail(t);
                    setErrors(e => ({ ...e, email: '' }));
                  }}
                  placeholder="you@example.com"
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  error={errors.email}
                  clearable
                  containerStyle={{ marginBottom: spacing.md }}
                />
                <Input
                  label="Password"
                  leftIcon="lock-outline"
                  value={password}
                  onChangeText={t => {
                    setPassword(t);
                    setErrors(e => ({ ...e, password: '' }));
                  }}
                  placeholder="Min. 8 characters"
                  isPassword
                  error={errors.password}
                  containerStyle={{ marginBottom: spacing.lg }}
                />
              </>
            ) : (
              <>
                <FormField
                  label="Full Name"
                  leftIcon="account-outline"
                  value={name}
                  onChangeText={t => {
                    setName(t);
                    setErrors(e => ({ ...e, name: '' }));
                  }}
                  placeholder="Jane Doe"
                  autoCapitalize="words"
                  autoCorrect={false}
                  error={errors.name}
                  isValid={name.trim().length >= 2}
                  containerStyle={{ marginBottom: spacing.md }}
                />

                <FormField
                  label="Email Address"
                  leftIcon="email-outline"
                  value={email}
                  onChangeText={t => {
                    setEmail(t);
                    setErrors(e => ({ ...e, email: '' }));
                  }}
                  placeholder="you@example.com"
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
                    setErrors(e => ({ ...e, password: '' }));
                  }}
                  placeholder="Min. 8 characters"
                  isPassword
                  error={errors.password}
                  isValid={password.length >= 8}
                  containerStyle={{ marginBottom: spacing.lg }}
                />
              </>
            )}

            {/* Submit Button with Radiant Gradient */}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Create your account"
              disabled={loading || success}
              onPress={() => {
                hapticFeedback.mediumClick();
                void submit();
              }}
              style={({ pressed }) => [
                styles.submitBtn,
                pressed && { opacity: 0.9, transform: [{ scale: 0.99 }] },
                (loading || success) && { opacity: 0.7 },
              ]}>
              <LinearGradient
                colors={['#6366F1', '#4F46E5']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.submitGradient}>
                {loading ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <View style={styles.btnContent}>
                    <AppText size={15} weight="bold" color="#FFFFFF">
                      Create Account
                    </AppText>
                    <Icon
                      name="arrow-right"
                      size={18}
                      color="#FFFFFF"
                      style={{ marginLeft: 6 }}
                    />
                  </View>
                )}
              </LinearGradient>
            </Pressable>

            {/* Terms note */}
            <AppText
              variant="caption"
              color={colors.textTertiary}
              align="center"
              style={styles.terms}>
              By signing up you agree to LocalMind's privacy-first, on-premises terms.
            </AppText>

            <Divider spacing={14} />

            {/* Footer */}
            <View style={styles.footer}>
              <AppText size={13} color={colors.textSecondary}>
                Already have an account?{' '}
              </AppText>
              <Pressable
                onPress={() => navigation.navigate('Login')}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Navigate to sign in">
                <AppText size={13} weight="bold" color={colors.primary}>
                  Sign In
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
  infoBox: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    marginBottom: spacing.md,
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
  submitBtn: {
    width: '100%',
    borderRadius: radius.pill,
    overflow: 'hidden',
    marginTop: spacing.xs,
    shadowColor: '#6366F1',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 4,
  },
  submitGradient: {
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  terms: {
    marginTop: spacing.sm,
    lineHeight: 16,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: spacing.xs,
  },
});
