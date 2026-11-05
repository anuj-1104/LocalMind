/**
 * LocalMind AI — PressableScale UI Primitive.
 * UI-thread spring physics powered by react-native-reanimated 3 worklets.
 * Features:
 * - 0.96 scale spring on touch down with zero JS-thread lag
 * - Light haptic tick via hapticService
 * - Reduced-motion adaptation via useMotion() hook
 * - Android Material ripple support
 */
import React, { useCallback } from 'react';
import {
  Platform,
  Pressable,
  StyleProp,
  ViewStyle,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { useMotion } from '../../hooks/useMotion';
import { tokens } from '../../theme/tokens';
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
  /** Scale at full press (default 0.96). */
  pressScale?: number;
  hitSlop?: any;
  /** Enable haptic tick on press (default true). */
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
  accessibilityHint,
  pressScale = 0.96,
  hitSlop,
  haptic = true,
  enableRipple = true,
}) => {
  const { isReducedMotion, getSpring } = useMotion();
  const pressed = useSharedValue(0);

  const animStyle = useAnimatedStyle(() => {
    if (isReducedMotion) {
      return {
        opacity: withSpring(pressed.value ? 0.8 : 1, getSpring('snappy')),
      };
    }
    return {
      transform: [
        {
          scale: withSpring(pressed.value ? pressScale : 1, getSpring('snappy')),
        },
      ],
      opacity: withSpring(pressed.value ? 0.92 : 1, getSpring('snappy')),
    };
  });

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
