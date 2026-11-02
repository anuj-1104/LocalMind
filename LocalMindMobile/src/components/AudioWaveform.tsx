/**
 * AudioWaveform — GPU-accelerated multi-bar real-time animated audio visualizer.
 * Uses transform: [{ scaleY }] with useNativeDriver: true for 60/120 FPS performance
 * with zero JavaScript thread blocking.
 */
import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { useTheme } from '../theme/useTheme';

interface Props {
  isActive: boolean;
  barCount?: number;
  color?: string;
  maxHeight?: number;
  barWidth?: number;
}

export const AudioWaveform: React.FC<Props> = ({
  isActive,
  barCount = 7,
  color,
  maxHeight = 32,
  barWidth = 4,
}) => {
  const theme = useTheme();
  const barColor = color || theme.colors.primary;

  const scales = useRef(
    Array.from({ length: barCount }, () => new Animated.Value(0.25)),
  ).current;

  useEffect(() => {
    if (!isActive) {
      scales.forEach(s => {
        Animated.timing(s, {
          toValue: 0.25,
          duration: 180,
          useNativeDriver: true,
        }).start();
      });
      return;
    }

    const animations = scales.map((s, i) => {
      const targetScale = i % 2 === 0 ? 0.95 : 0.65;
      const duration = 240 + (i * 40);

      return Animated.loop(
        Animated.sequence([
          Animated.timing(s, {
            toValue: targetScale,
            duration,
            useNativeDriver: true,
          }),
          Animated.timing(s, {
            toValue: 0.25 + ((i % 3) * 0.1),
            duration: duration * 0.9,
            useNativeDriver: true,
          }),
        ]),
      );
    });

    animations.forEach(anim => anim.start());

    return () => {
      animations.forEach(anim => anim.stop());
    };
  }, [isActive, scales]);

  return (
    <View style={[styles.container, { height: maxHeight }]}>
      {scales.map((s, i) => (
        <Animated.View
          key={i}
          style={[
            styles.bar,
            {
              width: barWidth,
              height: maxHeight,
              backgroundColor: barColor,
              borderRadius: barWidth / 2,
              transform: [{ scaleY: s }],
            },
          ]}
        />
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  bar: {
    minHeight: 4,
  },
});
