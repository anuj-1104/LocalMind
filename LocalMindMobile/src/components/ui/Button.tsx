/**
 * LocalMind AI — Modern Button UI Primitive.
 * Features:
 * - Linear/Apple-grade aesthetics with solid & glassmorphism variants
 * - Tactile UI-thread spring scaling via PressableScale
 * - Integrated ActivityIndicator loading state preserving dimensions
 * - Left/Right icon support with optical spacing
 * - Full backwards-compatibility with existing ButtonProps
 */
import React from 'react';
import {
  ActivityIndicator,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';
import { PressableScale } from './PressableScale';
import { AppText } from '../AppText';
import { Icon, type IconName } from '../Icon';
import { useTheme } from '../../theme/useTheme';
import { radius, spacing } from '../../theme/spacing';

export interface ButtonProps {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'outlined' | 'secondary' | 'ghost' | 'text' | 'danger' | 'tonal' | 'glass';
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
  const { colors, dark } = theme;

  const isDisabled = Boolean(disabled || loading);

  // Variant Styling
  const variantStyles = {
    primary: {
      bg: dark ? '#6366F1' : '#4F46E5',
      text: '#FFFFFF',
      border: 'transparent',
      borderWidth: 0,
    },
    secondary: {
      bg: dark ? '#1E2333' : '#F1F5F9',
      text: colors.textPrimary,
      border: dark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(15, 23, 42, 0.08)',
      borderWidth: 1,
    },
    outlined: {
      bg: 'transparent',
      text: dark ? '#A5B4FC' : colors.primary,
      border: dark ? 'rgba(165, 180, 252, 0.45)' : colors.primary,
      borderWidth: 1.5,
    },
    ghost: {
      bg: 'transparent',
      text: colors.textPrimary,
      border: 'transparent',
      borderWidth: 0,
    },
    text: {
      bg: 'transparent',
      text: dark ? '#A5B4FC' : colors.primary,
      border: 'transparent',
      borderWidth: 0,
    },
    danger: {
      bg: dark ? '#EF4444' : '#DC2626',
      text: '#FFFFFF',
      border: 'transparent',
      borderWidth: 0,
    },
    tonal: {
      bg: dark ? 'rgba(99, 102, 241, 0.22)' : '#EEF2FF',
      text: dark ? '#C7D2FE' : colors.primary,
      border: dark ? 'rgba(129, 140, 248, 0.35)' : 'rgba(79, 70, 229, 0.18)',
      borderWidth: 1,
    },
    glass: {
      bg: dark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(255, 255, 255, 0.8)',
      text: colors.textPrimary,
      border: dark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(15, 23, 42, 0.1)',
      borderWidth: 1,
    },
  }[variant];

  // Size Styling
  const sizeConfig = {
    sm: {
      minHeight: 38,
      paddingVertical: 8,
      paddingHorizontal: spacing.md,
      fontSize: 13,
      iconSize: 15,
      radius: radius.md,
    },
    md: {
      minHeight: 48,
      paddingVertical: 11,
      paddingHorizontal: spacing.lg,
      fontSize: 15,
      iconSize: 18,
      radius: radius.lg,
    },
    lg: {
      minHeight: 54,
      paddingVertical: 13,
      paddingHorizontal: spacing['2xl'],
      fontSize: 16.5,
      iconSize: 20,
      radius: radius.xl,
    },
  }[size];

  const buttonStyle: ViewStyle = {
    backgroundColor: variantStyles.bg,
    borderColor: variantStyles.border,
    borderWidth: variantStyles.borderWidth,
    borderRadius: sizeConfig.radius,
    borderCurve: 'continuous',
    minHeight: sizeConfig.minHeight,
    paddingVertical: sizeConfig.paddingVertical,
    paddingHorizontal: sizeConfig.paddingHorizontal,
    opacity: isDisabled ? 0.55 : 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    width: fullWidth ? '100%' : undefined,
    alignSelf: fullWidth ? 'stretch' : 'auto',
  };

  const renderContent = () => {
    if (loading) {
      return (
        <ActivityIndicator
          size="small"
          color={variantStyles.text}
          style={styles.spinner}
        />
      );
    }

    return (
      <View style={styles.contentRow}>
        {icon && iconPosition === 'left' ? (
          <Icon
            name={icon}
            size={sizeConfig.iconSize}
            color={variantStyles.text}
            style={styles.leftIcon}
          />
        ) : null}

        <AppText
          weight="semibold"
          size={sizeConfig.fontSize}
          color={variantStyles.text}
          align="center">
          {title}
        </AppText>

        {icon && iconPosition === 'right' ? (
          <Icon
            name={icon}
            size={sizeConfig.iconSize}
            color={variantStyles.text}
            style={styles.rightIcon}
          />
        ) : null}
      </View>
    );
  };

  return (
    <PressableScale
      testID={testID}
      disabled={isDisabled}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={accessibilityHint}
      containerStyle={fullWidth ? styles.fullWidthContainer : undefined}
      style={[buttonStyle, style]}>
      {renderContent()}
    </PressableScale>
  );
};

const styles = StyleSheet.create({
  fullWidthContainer: {
    width: '100%',
  },
  contentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  leftIcon: {
    marginRight: 8,
  },
  rightIcon: {
    marginLeft: 8,
  },
  spinner: {
    marginVertical: 2,
  },
});

