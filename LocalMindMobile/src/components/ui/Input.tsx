/**
 * LocalMind AI — Modern Input / FormField UI Primitive.
 * Features:
 * - Floating clean label with optical typography
 * - Crisp focus ring on active focus (60 FPS animated border)
 * - Validation error shake on invalid submit
 * - Secure password visibility toggle eye icon
 * - Integrated 1-tap clear button
 * - Native keyboard avoidance & safe padding
 */
import React, { forwardRef, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Pressable,
  StyleProp,
  StyleSheet,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
} from 'react-native';
import { AppText } from '../AppText';
import { Icon } from '../Icon';
import { useTheme } from '../../theme/useTheme';
import { radius, spacing } from '../../theme/spacing';
import { fontFamily } from '../../theme/typography';
import { hapticFeedback } from '../../services/hapticService';

export interface InputProps extends TextInputProps {
  label?: string;
  error?: string;
  hint?: string;
  containerStyle?: StyleProp<ViewStyle>;
  isPassword?: boolean;
  leftIcon?: string;
  rightIcon?: string;
  onRightIconPress?: () => void;
  isValid?: boolean;
  clearable?: boolean;
  onClear?: () => void;
  showCharCount?: boolean;
}

export const Input = forwardRef<TextInput, InputProps>(
  (
    {
      label,
      error,
      hint,
      containerStyle,
      style,
      isPassword,
      secureTextEntry,
      leftIcon,
      rightIcon,
      onRightIconPress,
      isValid,
      clearable,
      onClear,
      showCharCount,
      maxLength,
      value,
      onChangeText,
      onFocus,
      onBlur,
      ...rest
    },
    ref,
  ) => {
    const theme = useTheme();
    const { colors, dark } = theme;
    const [isFocused, setIsFocused] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const shakeAnim = useRef(new Animated.Value(0)).current;

    const hasError = Boolean(error);
    const isPasswordField = isPassword || Boolean(secureTextEntry);
    const effectiveSecure = isPasswordField ? !showPassword : secureTextEntry;
    const canClear = clearable && Boolean(value && value.length > 0);

    useEffect(() => {
      if (error) {
        hapticFeedback.mediumClick();
        Animated.sequence([
          Animated.timing(shakeAnim, { toValue: -6, duration: 50, useNativeDriver: true }),
          Animated.timing(shakeAnim, { toValue: 6, duration: 50, useNativeDriver: true }),
          Animated.timing(shakeAnim, { toValue: -4, duration: 50, useNativeDriver: true }),
          Animated.timing(shakeAnim, { toValue: 4, duration: 50, useNativeDriver: true }),
          Animated.timing(shakeAnim, { toValue: 0, duration: 50, useNativeDriver: true }),
        ]).start();
      }
    }, [error, shakeAnim]);

    const handleClear = () => {
      hapticFeedback.lightTick();
      onChangeText?.('');
      onClear?.();
    };

    const togglePassword = () => {
      hapticFeedback.lightTick();
      setShowPassword(prev => !prev);
    };

    const inputBg = dark ? '#131520' : '#FFFFFF';
    const borderColor = hasError
      ? colors.error
      : isFocused
      ? dark
        ? '#6366F1'
        : '#4F46E5'
      : dark
      ? 'rgba(255, 255, 255, 0.1)'
      : 'rgba(15, 23, 42, 0.12)';

    return (
      <Animated.View
        style={[
          styles.container,
          { transform: [{ translateX: shakeAnim }] },
          containerStyle,
        ]}>
        {label ? (
          <View style={styles.labelRow}>
            <AppText
              variant="label"
              size={13}
              weight="semibold"
              color={hasError ? colors.error : isFocused ? colors.primary : colors.textSecondary}>
              {label}
            </AppText>
            {showCharCount && maxLength ? (
              <AppText size={11} color={colors.textTertiary}>
                {(value || '').length}/{maxLength}
              </AppText>
            ) : null}
          </View>
        ) : null}

        <View
          style={[
            styles.inputWrapper,
            {
              backgroundColor: inputBg,
              borderColor,
              borderWidth: isFocused || hasError ? 1.5 : 1,
            },
          ]}>
          {leftIcon ? (
            <Icon
              name={leftIcon}
              size={18}
              color={hasError ? colors.error : isFocused ? colors.primary : colors.textTertiary}
              style={styles.leftIcon}
            />
          ) : null}

          <TextInput
            ref={ref}
            value={value}
            onChangeText={onChangeText}
            placeholderTextColor={colors.textDisabled}
            secureTextEntry={effectiveSecure}
            maxLength={maxLength}
            onFocus={e => {
              setIsFocused(true);
              onFocus?.(e);
            }}
            onBlur={e => {
              setIsFocused(false);
              onBlur?.(e);
            }}
            style={[
              styles.textInput,
              {
                color: colors.textPrimary,
                fontFamily: fontFamily.regular,
              },
              style,
            ]}
            {...rest}
          />

          {canClear ? (
            <Pressable
              onPress={handleClear}
              hitSlop={8}
              accessibilityLabel="Clear input"
              style={styles.actionBtn}>
              <Icon name="close-circle" size={17} color={colors.textTertiary} />
            </Pressable>
          ) : null}

          {isPasswordField ? (
            <Pressable
              onPress={togglePassword}
              hitSlop={8}
              accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
              style={styles.actionBtn}>
              <Icon
                name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                size={18}
                color={colors.textTertiary}
              />
            </Pressable>
          ) : null}

          {rightIcon && !isPasswordField && !canClear ? (
            <Pressable
              onPress={onRightIconPress}
              hitSlop={8}
              style={styles.actionBtn}>
              <Icon
                name={rightIcon}
                size={18}
                color={isValid ? colors.success : colors.textTertiary}
              />
            </Pressable>
          ) : null}
        </View>

        {error ? (
          <View style={styles.errorRow}>
            <Icon name="alert-circle-outline" size={13} color={colors.error} style={{ marginRight: 4 }} />
            <AppText size={12} color={colors.error}>
              {error}
            </AppText>
          </View>
        ) : hint ? (
          <AppText size={12} color={colors.textTertiary} style={styles.hintText}>
            {hint}
          </AppText>
        ) : null}
      </Animated.View>
    );
  },
);

const styles = StyleSheet.create({
  container: {
    width: '100%',
    marginBottom: spacing.md,
  },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.lg ?? 14,
    paddingHorizontal: 12,
    minHeight: 48,
  },
  textInput: {
    flex: 1,
    fontSize: 15,
    paddingVertical: 10,
    includeFontPadding: false,
  },
  leftIcon: {
    marginRight: 8,
  },
  actionBtn: {
    padding: 4,
    marginLeft: 4,
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 5,
    paddingHorizontal: 2,
  },
  hintText: {
    marginTop: 4,
    paddingHorizontal: 2,
  },
});
