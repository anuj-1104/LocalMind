/**
 * Blinking cursor component for live streaming AI responses.
 * Renders an inline text block (' ▌') or standalone caret pill.
 * Fully compatible with all Android and iOS system fonts.
 */
import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, type TextStyle, type ViewStyle } from 'react-native';
import { useTheme } from '../theme/useTheme';

interface BlinkingCursorProps {
  color?: string;
  size?: number;
  standalone?: boolean;
  style?: TextStyle | ViewStyle;
}

export const BlinkingCursor: React.FC<BlinkingCursorProps> = ({
  color,
  size = 15,
  standalone = false,
  style,
}) => {
  const theme = useTheme();
  const opacityAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacityAnim, {
          toValue: 0.1,
          duration: 450,
          useNativeDriver: true,
        }),
        Animated.timing(opacityAnim, {
          toValue: 1,
          duration: 450,
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacityAnim]);

  const defaultCursorColor = theme.dark ? '#FFFFFF' : '#000000';
  const cursorColor = color ?? defaultCursorColor;

  if (standalone) {
    return (
      <Animated.View
        style={[
          styles.standalonePill,
          {
            backgroundColor: cursorColor,
            height: size,
            opacity: opacityAnim,
          },
          style as ViewStyle,
        ]}
      />
    );
  }

  return (
    <Animated.Text
      accessibilityLabel="blinking cursor"
      style={[
        styles.inlineCursor,
        {
          color: cursorColor,
          fontSize: size,
          opacity: opacityAnim,
        },
        style as TextStyle,
      ]}>
      {' ▌'}
    </Animated.Text>
  );
};

const styles = StyleSheet.create({
  inlineCursor: {
    fontWeight: '900',
    includeFontPadding: false,
  },
  standalonePill: {
    width: 3,
    borderRadius: 1.5,
  },
});
