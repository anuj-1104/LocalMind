/**
 * Modern Avatar Component.
 * - Gradient background with subtle border for high-end modern appearance
 * - Clean, sanitized alphanumeric initials with zero font clipping
 * - Perfectly centered on all Android and iOS device densities
 */
import React from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { useTheme } from '../theme/useTheme';

interface AvatarProps {
  name?: string;
  size?: number;
  color?: string;
}

function initialsOf(name?: string): string {
  if (!name) return 'U';
  // Strip non-alphanumeric noise, keep clean ASCII letters & numbers
  const cleaned = name.replace(/[^a-zA-Z0-9\s]/g, '').trim();
  if (!cleaned) {
    const raw = name.trim();
    return raw ? raw.charAt(0).toUpperCase() : 'U';
  }
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return parts[0].charAt(0).toUpperCase();
  }
  return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
}

export const Avatar: React.FC<AvatarProps> = ({ name, size = 44, color }) => {
  const theme = useTheme();
  const initials = initialsOf(name);
  const fontSize = Math.round(size * (initials.length > 1 ? 0.38 : 0.44));

  const gradientColors: string[] = color
    ? [color, color]
    : theme.dark
    ? ['#6366F1', '#4F46E5']
    : ['#4F46E5', '#4338CA'];

  return (
    <View
      accessibilityLabel={`Avatar for ${name ?? 'user'}`}
      style={[
        styles.wrapper,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          borderColor: theme.dark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(99, 102, 241, 0.25)',
        },
      ]}>
      <LinearGradient
        colors={gradientColors}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.gradient, { width: size, height: size, borderRadius: size / 2 }]}>
        <Text
          style={[
            styles.initialText,
            {
              fontSize,
              lineHeight: Math.round(fontSize * 1.2),
              fontFamily: Platform.OS === 'android' ? 'Inter-Bold' : undefined,
            },
          ]}>
          {initials}
        </Text>
      </LinearGradient>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    borderWidth: 1.5,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  gradient: {
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    height: '100%',
  },
  initialText: {
    color: '#FFFFFF',
    fontWeight: '700',
    textAlign: 'center',
    includeFontPadding: false,
  },
});
