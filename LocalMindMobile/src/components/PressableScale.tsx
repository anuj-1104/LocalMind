/**
 * PressableScale — Production-grade tactile touch target.
 * Combines Reanimated v3 spring scaling on UI thread (60fps),
 * Android Material ripple effect, and subtle haptic feedback.
 */
import React, { useCallback } from 'react';
import {
  Platform,
  Pressable,
  StyleProp,
  StyleSheet,
  ViewStyle,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { useTheme } from '../theme/useTheme';
import { tokens } from '../theme/tokens';
import { hapticFeedback } from '../services/hapticService';

export interface PressableScaleProps {
  id?: string;
  testID?: string;
  onPress?: () => void;
  onLongPress?: () => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  containerStyle?: StyleProp<ViewStyle>;
  children: React.ReactNode;
  accessibilityRole?: any;
  accessibilityLabel?: string;
  accessibilityState?: any;
  /** Scale at full press (default 0.97). */
  pressScale?: number;
  hitSlop?: any;
  /** Enable haptic tick on press (default false for smooth feel). */
  haptic?: boolean;
  /** Enable Android ripple (default true). */
  enableRipple?: boolean;
}

export const PressableScale: React.FC<PressableScaleProps> = ({
  id,
  testID,
  onPress,
  onLongPress,
  disabled,
  style,
  containerStyle,
  children,
  accessibilityRole = 'button',
  accessibilityLabel,
  accessibilityState,
  pressScale = 0.97,
  hitSlop,
  haptic = true,
  enableRipple = true,
}) => {
  const theme = useTheme();
  const pressed = useSharedValue(0);

  const animStyle = useAnimatedStyle(() => ({
    transform: [
      {
        scale: withSpring(pressed.value ? pressScale : 1, tokens.springs.interactive),
      },
    ],
    opacity: withSpring(pressed.value ? 0.94 : 1, tokens.springs.snappy),
  }));

  const handlePressIn = useCallback(() => {
    if (disabled) return;
    pressed.value = 1;
    if (haptic) {
      hapticFeedback.lightTick();
    }
  }, [disabled, haptic, pressed]);

  const handlePressOut = useCallback(() => {
    pressed.value = 0;
  }, [pressed]);

  const flatStyle = StyleSheet.flatten(style);
  const layoutWrapperStyle: ViewStyle = {};
  if (flatStyle) {
    if (flatStyle.flex !== undefined) layoutWrapperStyle.flex = flatStyle.flex;
    if (flatStyle.flexGrow !== undefined) layoutWrapperStyle.flexGrow = flatStyle.flexGrow;
    if (flatStyle.flexShrink !== undefined) layoutWrapperStyle.flexShrink = flatStyle.flexShrink;
    if (flatStyle.flexBasis !== undefined) layoutWrapperStyle.flexBasis = flatStyle.flexBasis;
    if (flatStyle.alignSelf !== undefined) layoutWrapperStyle.alignSelf = flatStyle.alignSelf;
  }

  return (
    <Animated.View style={[layoutWrapperStyle, animStyle, containerStyle]}>
      <Pressable
        testID={testID || id}
        onPress={onPress}
        onLongPress={onLongPress}
        disabled={disabled}
        accessibilityRole={accessibilityRole}
        accessibilityLabel={accessibilityLabel}
        accessibilityState={accessibilityState}
        hitSlop={hitSlop}
        android_ripple={
          enableRipple && !disabled && Platform.OS === 'android'
            ? tokens.ripple(theme.dark)
            : undefined
        }
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        style={style}>
        {children}
      </Pressable>
    </Animated.View>
  );
};
