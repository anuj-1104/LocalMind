/** Buttons — primary/outlined/text/danger/tonal variants with smooth scaling press feedback + loading state. */
import React, {useRef} from 'react';
import {
  ActivityIndicator,
  Animated,
  Platform,
  Pressable,
  StyleProp,
  StyleSheet,
  ViewStyle,
} from 'react-native';
import {AppText} from './AppText';
import {Icon, type IconName} from './Icon';
import {useTheme} from '../theme/useTheme';
import {radius, spacing} from '../theme/spacing';
import {tokens} from '../theme/tokens';
import {hapticFeedback} from '../services/hapticService';

interface ButtonProps {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'outlined' | 'secondary' | 'ghost' | 'text' | 'danger' | 'tonal';
  size?: 'sm' | 'md' | 'lg';
  disabled?: boolean;
  loading?: boolean;
  icon?: IconName;
  iconPosition?: 'left' | 'right';
  style?: StyleProp<ViewStyle>;
  fullWidth?: boolean;
  accessibilityHint?: string;
  testID?: string;
}

export const Button: React.FC<ButtonProps> = ({
  title,
  onPress,
  variant = 'primary',
  size = 'md',
  disabled,
  loading,
  icon,
  iconPosition = 'left',
  style,
  fullWidth = true,
  accessibilityHint,
  testID,
}) => {
  const theme = useTheme();
  const {colors} = theme;
  const scale = useRef(new Animated.Value(1)).current;

  const bg = {
    primary: colors.primary,
    secondary: colors.surfaceContainerHigh,
    outlined: 'transparent',
    ghost: 'transparent',
    text: 'transparent',
    danger: colors.error,
    tonal: colors.primaryContainer,
  }[variant];

  const fg = {
    primary: colors.onPrimary,
    secondary: colors.textPrimary,
    outlined: colors.primary,
    ghost: colors.textPrimary,
    text: colors.primary,
    danger: colors.onError,
    tonal: colors.onPrimaryContainer,
  }[variant];

  const sizeStyles = {
    sm: {paddingVertical: 8, paddingHorizontal: spacing.md, minHeight: 38, fontSize: 13},
    md: {paddingVertical: 12, paddingHorizontal: spacing.lg, minHeight: 48, fontSize: 15},
    lg: {paddingVertical: 15, paddingHorizontal: spacing['2xl'], minHeight: 54, fontSize: 16},
  }[size];

  const isDisabled = Boolean(disabled || loading);

  const handlePressIn = () => {
    if (isDisabled) return;
    hapticFeedback.lightTick();
    Animated.spring(scale, {
      toValue: 0.97,
      useNativeDriver: true,
      speed: 30,
      bounciness: 0,
    }).start();
  };

  const handlePressOut = () => {
    Animated.spring(scale, {
      toValue: 1,
      useNativeDriver: true,
      speed: 30,
      bounciness: 4,
    }).start();
  };

  return (
    <Animated.View style={[{transform: [{scale}]}, fullWidth && styles.fullWidth]}>
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={title}
        accessibilityHint={accessibilityHint}
        accessibilityState={{disabled: isDisabled, busy: loading}}
        disabled={isDisabled}
        onPress={onPress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        android_ripple={
          !isDisabled && Platform.OS === 'android'
            ? tokens.ripple(theme.dark, false)
            : undefined
        }
        style={[
          styles.base,
          {
            paddingVertical: sizeStyles.paddingVertical,
            paddingHorizontal: sizeStyles.paddingHorizontal,
            minHeight: sizeStyles.minHeight,
            backgroundColor: bg,
          },
          fullWidth && styles.fullWidth,
          variant === 'outlined' && {borderWidth: 1.5, borderColor: colors.outlineVariant},
          isDisabled && styles.disabled,
          style,
        ]}>
        {loading ? (
          <ActivityIndicator color={fg} size="small" />
        ) : (
          <>
            {icon && iconPosition === 'left' ? (
              <Icon name={icon} size={size === 'sm' ? 16 : 18} color={fg} style={{marginRight: spacing.sm}} />
            ) : null}
            <AppText weight="bold" color={fg} style={{fontSize: sizeStyles.fontSize}}>
              {title}
            </AppText>
            {icon && iconPosition === 'right' ? (
              <Icon name={icon} size={size === 'sm' ? 16 : 18} color={fg} style={{marginLeft: spacing.sm}} />
            ) : null}
          </>
        )}
      </Pressable>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md, // 12px button standard
    overflow: 'hidden',
  },
  fullWidth: {width: '100%'},
  disabled: {opacity: 0.45},
});
