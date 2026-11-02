/**
 * LocalMind Design System — Typography.
 * Uses Inter — the professional UI typeface from rsms/inter (v4.1).
 * Same font as Linear, Vercel, Notion, Figma, GitHub.
 */
import {Platform} from 'react-native';

export const fontFamily = {
  // Inter weights — each maps to its own TTF file on Android
  regular:  Platform.select({ ios: 'Inter-Regular',   android: 'Inter-Regular'   }),
  medium:   Platform.select({ ios: 'Inter-Medium',    android: 'Inter-Medium'    }),
  semibold: Platform.select({ ios: 'Inter-SemiBold',  android: 'Inter-SemiBold'  }),
  bold:     Platform.select({ ios: 'Inter-Bold',      android: 'Inter-Bold'      }),
  black:    Platform.select({ ios: 'Inter-Bold',      android: 'Inter-Bold'      }),
  // Monospace — JetBrains Mono fallback, else system mono
  mono: Platform.select({ ios: 'Courier New', android: 'monospace' }),
};

export const fontSize = {
  xxs:   10,
  xs:    11,
  sm:    12,
  base:  14,
  md:    15,
  lg:    16,
  xl:    18,
  '2xl': 20,
  '3xl': 24,
  '4xl': 30,
};

export const lineHeight = {
  tight:   1.15,
  normal:  1.35,  // Inter reads slightly taller than Roboto
  relaxed: 1.55,
  loose:   1.75,
};

export type FontSizeKey = keyof typeof fontSize;

export const typography = {
  display: {
    fontSize: 32,
    lineHeight: 38,
    fontFamily: fontFamily.bold,
    letterSpacing: -0.8,   // Inter looks great tight at display size
  },
  h1: {
    fontSize: 26,
    lineHeight: 32,
    fontFamily: fontFamily.bold,
    letterSpacing: -0.4,
  },
  h2: {
    fontSize: 20,
    lineHeight: 27,
    fontFamily: fontFamily.semibold,
    letterSpacing: -0.2,
  },
  h3: {
    fontSize: 17,
    lineHeight: 23,
    fontFamily: fontFamily.semibold,
    letterSpacing: -0.1,
  },
  body: {
    fontSize: 15,
    lineHeight: 23,
    fontFamily: fontFamily.regular,
    letterSpacing: 0.0,
  },
  bodySmall: {
    fontSize: 13,
    lineHeight: 19,
    fontFamily: fontFamily.regular,
    letterSpacing: 0.0,
  },
  caption: {
    fontSize: 11,
    lineHeight: 16,
    fontFamily: fontFamily.regular,
    letterSpacing: 0.1,
  },
  button: {
    fontSize: 14,
    lineHeight: 20,
    fontFamily: fontFamily.medium,
    letterSpacing: 0.1,
  },
  label: {
    fontSize: 11,
    lineHeight: 15,
    fontFamily: fontFamily.semibold,
    letterSpacing: 0.5,   // Uppercase labels benefit from wider tracking
  },
} as const;

