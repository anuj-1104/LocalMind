/**
 * Modern Material 3 Floating Action Button (FAB).
 * Supports circular icon-only or extended pill with label.
 * Tactile spring physics, 60fps native driver animation, and haptics.
 */
import React, { useRef } from 'react';
import {
  Animated,
  Pressable,
  StyleProp,
  StyleSheet,
  ViewStyle,
} from 'react-native';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';
import { useTheme } from '../theme/useTheme';
import { radius, spacing, elevation } from '../theme/spacing';
import { hapticFeedback } from '../services/hapticService';

export interface FloatingActionButtonProps {
  icon: IconName;
  label?: string;
  onPress: () => void;
  position?: 'bottom-right' | 'bottom-center' | 'bottom-left';
  variant?: 'primary' | 'secondary' | 'surface';
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  testID?: string;
}

export const FloatingActionButton: React.FC<FloatingActionButtonProps> = ({
  icon,
  label,
  onPress,
  position = 'bottom-right',
  variant = 'primary',
  style,
  accessibilityLabel,
  testID,
}) => {
  const theme = useTheme();
  const scale = useRef(new Animated.Value(1)).current;

  const bg = {
    primary: theme.colors.primary,
    secondary: theme.colors.primaryContainer,
    surface: theme.colors.surfaceElevated,
  }[variant];

  const fg = {
    primary: theme.colors.onPrimary,
    secondary: theme.colors.onPrimaryContainer,
    surface: theme.colors.textPrimary,
  }[variant];

  const handlePressIn = () => {
    hapticFeedback.lightTick();
    Animated.spring(scale, {
      toValue: 0.92,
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

  const positionStyles: Record<string, ViewStyle> = {
    'bottom-right': { position: 'absolute', bottom: 20, right: 20 },
    'bottom-center': { position: 'absolute', bottom: 20, alignSelf: 'center' },
    'bottom-left': { position: 'absolute', bottom: 20, left: 20 },
  };

  return (
    <Animated.View
      style={[
        positionStyles[position],
        { transform: [{ scale }] },
        style,
      ]}>
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? label ?? 'Action button'}
        onPress={onPress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        style={[
          styles.button,
          elevation(3, theme.colors.shadow),
          {
            backgroundColor: bg,
            paddingHorizontal: label ? spacing.lg : 0,
            borderRadius: radius.pill,
          },
        ]}>
        <Icon name={icon} size={24} color={fg} />
        {label ? (
          <AppText
            variant="button"
            weight="bold"
            color={fg}
            style={styles.label}>
            {label}
          </AppText>
        ) : null}
      </Pressable>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  button: {
    height: 56,
    minWidth: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    marginLeft: 8,
  },
});
