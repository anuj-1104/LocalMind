/**
 * LocalMind AI — Production Design Tokens & Physics Engine.
 * Modeled after Google Material 3 & Spotify Android standards.
 */
import { Platform } from 'react-native';

export const tokens = {
  // 8-point geometric spacing grid
  spacing: {
    none: 0,
    xxs: 2,
    xs: 4,
    sm: 8,
    md: 12,
    lg: 16,
    xl: 20,
    '2xl': 24,
    '3xl': 32,
    '4xl': 40,
    '5xl': 48,
    '6xl': 64,
  },

  // Consistent corner radiuses
  radius: {
    none: 0,
    xs: 4,
    sm: 8,
    md: 12,
    lg: 16,
    xl: 20,
    '2xl': 24,
    '3xl': 32,
    pill: 9999,
    full: 9999,
  },

  // Android Material elevation & iOS ambient shadows
  elevation: {
    level0: {
      elevation: 0,
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 0 },
      shadowOpacity: 0,
      shadowRadius: 0,
    },
    level1: {
      elevation: 2,
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.08,
      shadowRadius: 3,
    },
    level2: {
      elevation: 4,
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.12,
      shadowRadius: 6,
    },
    level3: {
      elevation: 8,
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.16,
      shadowRadius: 10,
    },
    level4: {
      elevation: 12,
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.2,
      shadowRadius: 16,
    },
  },

  // Reanimated Spring Physics Presets
  springs: {
    interactive: {
      damping: 18,
      stiffness: 280,
      mass: 0.8,
    },
    snappy: {
      damping: 15,
      stiffness: 320,
      mass: 0.6,
    },
    gentle: {
      damping: 24,
      stiffness: 180,
      mass: 1,
    },
    bouncy: {
      damping: 12,
      stiffness: 240,
      mass: 0.9,
    },
  },

  // Touch Feedback
  touch: {
    minHeight: 48,
    pressScale: 0.97,
    hitSlop: { top: 8, bottom: 8, left: 8, right: 8 },
  },

  // Android Ripple Presets
  ripple: (isDark: boolean, borderless = false) => ({
    color: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.06)',
    borderless,
    foreground: Platform.OS === 'android',
  }),
} as const;

export type DesignTokens = typeof tokens;
