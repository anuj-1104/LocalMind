/**
 * LocalMind AI — Modern PressableScale Primitive.
 * Reanimated 3 UI-thread worklet button wrapper with:
 * - Spring scale 0.96 on press
 * - Light haptic tick via hapticService
 * - Respects OS Reduce Motion automatically via useMotion
 * - Full Android ripple and accessibility support
 */
import React, { useCallback } from 'react';
import {
  Platform,
  Pressable,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { useMotion } from '../../hooks/useMotion';
import { tokens } from '../../theme/tokens';
import { motion } from '../../theme/motion';
import { hapticFeedback } from '../../services/hapticService';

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
  accessibilityHint?: string;
  /** Active pressed scale target (default 0.96). */
  pressScale?: number;
  /** Touch hit slop in pixels. */
  hitSlop?: number | { top?: number; bottom?: number; left?: number; right?: number };
  /** Enable haptic tick on press (default true). */
  haptic?: boolean;
  /** Enable native Android ripple behind children (default true). */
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
  accessibilityHint,
  pressScale = 0.96,
  hitSlop,
  haptic = true,
  enableRipple = true,
}) => {
  const { isReducedMotion } = useMotion();
  const pressed = useSharedValue(0);

  const springConfig = isReducedMotion
    ? { damping: 30, stiffness: 300, mass: 1 }
    : motion.spring.snappy;

  const animStyle = useAnimatedStyle(() => {
    'worklet';
    if (isReducedMotion) {
      return {
        opacity: withSpring(pressed.value ? 0.8 : 1, springConfig),
      };
    }
    return {
      transform: [
        {
          scale: withSpring(pressed.value ? pressScale : 1, springConfig),
        },
      ],
      opacity: withSpring(pressed.value ? 0.92 : 1, springConfig),
    };
  }, [isReducedMotion, pressScale]);

  const handlePressIn = useCallback(() => {
    if (disabled) return;
    if (haptic) {
      hapticFeedback.lightTick();
    }
    pressed.value = 1;
  }, [disabled, haptic, pressed]);

  const handlePressOut = useCallback(() => {
    pressed.value = 0;
  }, [pressed]);

  return (
    <Animated.View style={[containerStyle, animStyle]}>
      <Pressable
        id={id}
        testID={testID}
        disabled={disabled}
        onPress={onPress}
        onLongPress={onLongPress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        hitSlop={hitSlop}
        accessibilityRole={accessibilityRole}
        accessibilityLabel={accessibilityLabel}
        accessibilityState={{ disabled: Boolean(disabled), ...accessibilityState }}
        accessibilityHint={accessibilityHint}
        android_ripple={
          enableRipple && Platform.OS === 'android'
            ? tokens.ripple(true, false)
            : undefined
        }
        style={style}>
        {children}
      </Pressable>
    </Animated.View>
  );
};
