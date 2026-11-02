/** Labeled text input with password toggle, focus ring, and validation error support. */
import React, {forwardRef, useEffect, useRef, useState} from 'react';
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
import {AppText} from './AppText';
import {Icon} from './Icon';
import {useTheme} from '../theme/useTheme';
import {radius, spacing} from '../theme/spacing';

interface FormFieldProps extends TextInputProps {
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

export const FormField = forwardRef<TextInput, FormFieldProps>(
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
    const {colors} = theme;
    const [isFocused, setIsFocused] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const shakeAnim = useRef(new Animated.Value(0)).current;

    const hasError = Boolean(error);
    const isPasswordField = isPassword || Boolean(secureTextEntry);
    const effectiveSecure = isPasswordField ? !showPassword : secureTextEntry;
    const canClear = clearable && Boolean(value && value.length > 0);

    useEffect(() => {
      if (error) {
        Animated.sequence([
          Animated.timing(shakeAnim, { toValue: -6, duration: 60, useNativeDriver: true }),
          Animated.timing(shakeAnim, { toValue: 6, duration: 60, useNativeDriver: true }),
          Animated.timing(shakeAnim, { toValue: -4, duration: 60, useNativeDriver: true }),
          Animated.timing(shakeAnim, { toValue: 4, duration: 60, useNativeDriver: true }),
          Animated.timing(shakeAnim, { toValue: 0, duration: 60, useNativeDriver: true }),
        ]).start();
      }
    }, [error, shakeAnim]);

    return (
      <View style={[styles.container, containerStyle]}>
        <View style={styles.labelRow}>
          {label ? (
            <AppText variant="label" weight="medium" color={colors.textSecondary} style={styles.label}>
              {label}
            </AppText>
          ) : null}
          {showCharCount && maxLength ? (
            <AppText variant="caption" color={colors.textTertiary}>
              {`${(value || '').length}/${maxLength}`}
            </AppText>
          ) : null}
        </View>

        <Animated.View
          style={[
            styles.inputWrapper,
            {
              backgroundColor: isFocused
                ? theme.dark
                  ? '#1B2030'
                  : colors.surfaceVariant
                : colors.surfaceContainer,
              borderColor: hasError
                ? colors.error
                : isFocused
                  ? colors.primary
                  : isValid
                    ? '#10B981'
                    : theme.dark
                      ? '#2A334A'
                      : colors.outlineVariant,
              borderWidth: isFocused || hasError || isValid ? 1.5 : 1,
              transform: [{ translateX: shakeAnim }],
            },
          ]}>
          {leftIcon ? (
            <Icon
              name={leftIcon as any}
              size={18}
              color={hasError ? colors.error : isFocused ? colors.primary : colors.textTertiary}
              style={styles.leftIcon}
            />
          ) : null}

          <TextInput
            ref={ref}
            value={value}
            onChangeText={onChangeText}
            maxLength={maxLength}
            placeholderTextColor={colors.textTertiary}
            selectionColor={colors.primary}
            secureTextEntry={effectiveSecure}
            onFocus={e => {
              setIsFocused(true);
              onFocus?.(e);
            }}
            onBlur={e => {
              setIsFocused(false);
              onBlur?.(e);
            }}
            style={[
              styles.input,
              {color: colors.textPrimary},
              style,
            ]}
            {...rest}
          />

          {canClear ? (
            <Pressable
              onPress={() => {
                if (onClear) {
                  onClear();
                } else if (onChangeText) {
                  onChangeText('');
                }
              }}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Clear input"
              style={styles.iconBtn}>
              <Icon name="close-circle" size={18} color={colors.textTertiary} />
            </Pressable>
          ) : null}

          {isPasswordField ? (
            <Pressable
              onPress={() => setShowPassword(p => !p)}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
              style={styles.eyeBtn}>
              <Icon
                name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                size={20}
                color={isFocused ? colors.primary : colors.textSecondary}
              />
            </Pressable>
          ) : null}

          {!isPasswordField && isValid && !hasError ? (
            <View style={styles.validCheck}>
              <Icon name="check-circle" size={18} color="#10B981" />
            </View>
          ) : null}

          {rightIcon && !isPasswordField ? (
            <Pressable
              onPress={onRightIconPress}
              disabled={!onRightIconPress}
              hitSlop={8}
              style={styles.iconBtn}>
              <Icon name={rightIcon as any} size={18} color={colors.textSecondary} />
            </Pressable>
          ) : null}
        </Animated.View>

        {hasError ? (
          <View style={styles.errorRow}>
            <Icon name="alert-circle-outline" size={14} color={colors.error} style={{marginRight: 4}} />
            <AppText variant="caption" color={colors.error} style={styles.errorText}>
              {error}
            </AppText>
          </View>
        ) : hint ? (
          <AppText variant="caption" color={colors.textTertiary} style={styles.hint}>
            {hint}
          </AppText>
        ) : null}
      </View>
    );
  },
);

const styles = StyleSheet.create({
  container: {marginBottom: spacing.lg},
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  label: {textTransform: 'none'},
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.md,
    minHeight: 48,
    paddingHorizontal: spacing.md,
  },
  leftIcon: {
    marginRight: spacing.sm,
  },
  input: {
    flex: 1,
    paddingVertical: 12,
    fontSize: 15,
  },
  iconBtn: {
    padding: 4,
    marginLeft: spacing.xs,
  },
  eyeBtn: {
    padding: 6,
    marginLeft: spacing.xs,
  },
  validCheck: {
    padding: 4,
    marginLeft: spacing.xs,
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.xs,
  },
  errorText: {flex: 1},
  hint: {marginTop: spacing.xs, marginLeft: 2},
});
