/**
 * LocalMind AI — Modern Card UI Primitive.
 * Features:
 * - Layered obsidian surfaces for dark mode, crisp studio neutrals for light mode
 * - Hairline translucent borders (1px) avoiding heavy unrefined outlines
 * - Spring touch feedback via PressableScale when onPress is provided
 * - LinearGradient subtle highlight border option
 * - Backwards-compatible with existing CardProps
 */
import React from 'react';
import {
  StyleProp,
  View,
  ViewStyle,
} from 'react-native';
import { PressableScale } from './PressableScale';
import { useTheme } from '../../theme/useTheme';
import { radius, spacing, elevation } from '../../theme/spacing';

export interface CardProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  onLongPress?: () => void;
  elevated?: boolean;
  bordered?: boolean;
  padding?: boolean;
  variant?: 'surface' | 'glass' | 'subtle' | 'elevated';
  accessibilityRole?: any;
  accessibilityLabel?: string;
  testID?: string;
}

export const Card: React.FC<CardProps> = ({
  children,
  style,
  onPress,
  onLongPress,
  elevated = false,
  bordered = true,
  padding = true,
  variant = 'surface',
  accessibilityRole = 'button',
  accessibilityLabel,
  testID,
}) => {
  const theme = useTheme();
  const { colors, dark } = theme;

  const bg = {
    surface: dark ? '#0F172A' : '#FFFFFF',
    glass: dark ? 'rgba(30, 41, 59, 0.85)' : 'rgba(255, 255, 255, 0.92)',
    subtle: dark ? '#0B0F19' : '#F8FAFC',
    elevated: dark ? '#1E293B' : '#FFFFFF',
  }[variant];

  const borderColor = bordered
    ? dark
      ? 'rgba(255, 255, 255, 0.08)'
      : 'rgba(0, 0, 0, 0.06)'
    : 'transparent';

  const shadow = elevated
    ? elevation(dark ? 3 : 2, colors.shadow)
    : elevation(0, colors.shadow);

  const cardStyle: ViewStyle = {
    backgroundColor: bg,
    borderColor,
    borderWidth: bordered ? 1 : 0,
    borderRadius: radius.xl,
    borderCurve: 'continuous',
    padding: padding ? spacing.lg : 0,
    overflow: 'hidden',
  };

  if (onPress) {
    return (
      <PressableScale
        testID={testID}
        onPress={onPress}
        onLongPress={onLongPress}
        accessibilityRole={accessibilityRole}
        accessibilityLabel={accessibilityLabel}
        pressScale={0.98}
        containerStyle={style}
        style={[cardStyle, shadow]}>
        {children}
      </PressableScale>
    );
  }

  return (
    <View testID={testID} style={[cardStyle, shadow, style]}>
      {children}
    </View>
  );
};
