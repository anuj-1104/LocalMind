/**
 * LocalMind AI — Modern Skeleton Shimmer UI Primitive.
 * Features:
 * - Staggered gradient shimmer wave running on native animation driver
 * - Presets for text lines, cards, circular avatars, and badges
 * - Respects useMotion() reduced motion mode (switches to static pulse)
 */
import React, { useEffect, useRef } from 'react';
import {
  Animated,
  DimensionValue,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { useTheme } from '../../theme/useTheme';
import { useMotion } from '../../hooks/useMotion';
import { radius } from '../../theme/spacing';

export interface SkeletonShimmerProps {
  width?: DimensionValue;
  height?: DimensionValue;
  borderRadius?: number;
  style?: StyleProp<ViewStyle>;
  variant?: 'text' | 'card' | 'circle' | 'pill';
}

export const SkeletonShimmer: React.FC<SkeletonShimmerProps> = ({
  width = '100%',
  height = 14,
  borderRadius,
  style,
  variant = 'text',
}) => {
  const theme = useTheme();
  const { isReducedMotion } = useMotion();
  const translateX = useRef(new Animated.Value(-1)).current;

  useEffect(() => {
    if (isReducedMotion) return;

    const anim = Animated.loop(
      Animated.timing(translateX, {
        toValue: 2,
        duration: 1400,
        useNativeDriver: true,
      }),
    );
    anim.start();

    return () => {
      anim.stop();
    };
  }, [translateX, isReducedMotion]);

  const shimmerTranslate = translateX.interpolate({
    inputRange: [-1, 2],
    outputRange: [-200, 400],
  });

  const baseBg = theme.dark ? '#181A26' : '#E2E8F0';
  const highlightColor = theme.dark
    ? 'rgba(255, 255, 255, 0.07)'
    : 'rgba(255, 255, 255, 0.65)';

  const calculatedRadius =
    borderRadius !== undefined
      ? borderRadius
      : variant === 'circle'
      ? 9999
      : variant === 'pill'
      ? radius.full
      : variant === 'card'
      ? radius.xl
      : radius.sm;

  return (
    <View
      style={[
        styles.container,
        {
          width,
          height: variant === 'circle' ? width : height,
          backgroundColor: baseBg,
          borderRadius: calculatedRadius,
        },
        style,
      ]}>
      {!isReducedMotion ? (
        <Animated.View
          style={[
            StyleSheet.absoluteFillObject,
            {
              transform: [{ translateX: shimmerTranslate }],
            },
          ]}>
          <LinearGradient
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            colors={['transparent', highlightColor, 'transparent']}
            style={StyleSheet.absoluteFillObject}
          />
        </Animated.View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    overflow: 'hidden',
  },
});

