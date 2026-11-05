/**
 * LocalMind Design System — Colors (WCAG AA Certified).
 * Pure neutral layered surfaces, high-contrast solid accents, and accessible typography.
 */

export interface ColorPalette {
  // Brand & Accents
  primary: string;
  onPrimary: string;
  primaryContainer: string;
  onPrimaryContainer: string;
  secondary: string;
  onSecondary: string;
  secondaryContainer: string;
  onSecondaryContainer: string;
  tertiary: string;
  accent: string;

  // Status & Feedback
  error: string;
  onError: string;
  errorContainer: string;
  onErrorContainer: string;
  success: string;
  successContainer: string;
  warning: string;
  warningContainer: string;
  onWarning: string;
  info: string;

  // Surfaces & Backgrounds
  background: string;
  onBackground: string;
  surface: string;
  surfaceElevated: string;
  onSurface: string;
  surfaceVariant: string;
  onSurfaceVariant: string;
  surfaceContainer: string;
  surfaceContainerHigh: string;
  card: string;

  // Inputs & Focus Rings
  inputBg: string;
  inputBorder: string;
  inputBorderFocus: string;
  glassBg: string;
  glassBorder: string;

  // Borders & Dividers
  outline: string;
  outlineVariant: string;
  divider: string;
  border: string;

  // Typography
  textPrimary: string;
  textSecondary: string;
  textTertiary: string;
  textDisabled: string;

  // Chat Bubbles
  bubbleUser: string;
  bubbleAi: string;

  // Code & Markdown
  codeBg: string;
  codeFg: string;
  inlineCodeBg: string;

  // Ambient & Scrim
  shadow: string;
  scrim: string;

  // Modern UI Redesign Tokens
  surfaceSubtle: string;
  borderSubtle: string;
  borderFocus: string;
  accentGlow: string;
  brandViolet: string;
  brandCyan: string;
  gradientCard: [string, string];
  gradientHeader: [string, string];
}

export const lightColors: ColorPalette = {
  primary: '#4F46E5', // Solid Indigo (6.29:1 contrast with #FFFFFF)
  onPrimary: '#FFFFFF',
  primaryContainer: '#EEF2FF',
  onPrimaryContainer: '#312E81',
  secondary: '#475569', // Clean Slate
  onSecondary: '#FFFFFF',
  secondaryContainer: '#F1F5F9',
  onSecondaryContainer: '#1E293B',
  tertiary: '#0284C7',
  accent: '#4F46E5',

  error: '#DC2626',
  onError: '#FFFFFF',
  errorContainer: '#FEE2E2',
  onErrorContainer: '#7F1D1D',
  success: '#10B981',
  successContainer: '#ECFDF5',
  warning: '#F59E0B',
  warningContainer: '#FEF3C7',
  onWarning: '#78350F', // Dark amber text (8.15:1 contrast against yellow/amber)
  info: '#0284C7',

  background: '#F8FAFC', // Crisp studio neutral
  onBackground: '#0F172A',
  surface: '#FFFFFF',
  surfaceElevated: '#FFFFFF',
  onSurface: '#0F172A',
  surfaceVariant: '#F1F5F9',
  onSurfaceVariant: '#334155',
  surfaceContainer: '#FFFFFF',
  surfaceContainerHigh: '#F1F5F9',
  card: '#FFFFFF',

  inputBg: '#FFFFFF',
  inputBorder: '#CBD5E1',
  inputBorderFocus: '#4F46E5', // 2px solid focus ring
  glassBg: '#FFFFFF',
  glassBorder: '#E2E8F0',

  outline: '#94A3B8',
  outlineVariant: '#E2E8F0', // Hairline clean border
  divider: '#E2E8F0',
  border: '#E2E8F0',

  textPrimary: '#0F172A', // 17.06:1 contrast
  textSecondary: '#475569', // 7.24:1 contrast
  textTertiary: '#64748B', // 4.55:1 contrast (AA Pass)
  textDisabled: '#94A3B8',

  bubbleUser: '#4F46E5',
  bubbleAi: '#F1F5F9',

  codeBg: '#0F172A',
  codeFg: '#C7D2FE',
  inlineCodeBg: '#EEF2FF',

  shadow: '#0F172A',
  scrim: 'rgba(15, 23, 42, 0.45)',

  surfaceSubtle: '#F8FAFC',
  borderSubtle: 'rgba(15, 23, 42, 0.08)',
  borderFocus: '#4F46E5',
  accentGlow: 'rgba(79, 70, 229, 0.12)',
  brandViolet: '#8B5CF6',
  brandCyan: '#06B6D4',
  gradientCard: ['#FFFFFF', '#F8FAFC'],
  gradientHeader: ['#FFFFFF', '#F1F5F9'],
};

export const darkColors: ColorPalette = {
  primary: '#5450E5', // High-contrast solid indigo (5.74:1 with #FFFFFF)
  onPrimary: '#FFFFFF',
  primaryContainer: '#1E1F30',
  onPrimaryContainer: '#E0E7FF',
  secondary: '#64748B', // Neutral slate accent (no purple tint)
  onSecondary: '#FFFFFF',
  secondaryContainer: '#181924',
  onSecondaryContainer: '#F1F5F9',
  tertiary: '#38BDF8',
  accent: '#5450E5',

  error: '#EF4444',
  onError: '#FFFFFF',
  errorContainer: 'rgba(239, 68, 68, 0.15)',
  onErrorContainer: '#FCA5A5',
  success: '#10B981',
  successContainer: 'rgba(16, 185, 129, 0.15)',
  warning: '#FBBF24',
  warningContainer: 'rgba(251, 191, 36, 0.15)',
  onWarning: '#0B0B0F', // Neutral black on warning yellow (11.77:1 contrast)
  info: '#38BDF8',

  background: '#0B0B0F', // Pure neutral dark background
  onBackground: '#F5F5F7',
  surface: '#14141B', // Flat neutral card surface
  surfaceElevated: '#1B1C26', // Elevated modals & sheets
  onSurface: '#F5F5F7',
  surfaceVariant: '#181924', // Subtle secondary filled areas
  onSurfaceVariant: '#A1A1AA',
  surfaceContainer: '#14141B',
  surfaceContainerHigh: '#1B1C26',
  card: '#14141B',

  inputBg: '#14141B',
  inputBorder: '#292933',
  inputBorderFocus: '#5450E5', // 2px solid crisp focus ring
  glassBg: '#1B1C26', // Solid elevated replacement (no blur stutter on Android)
  glassBorder: '#292933',

  outline: '#292933',
  outlineVariant: '#292933', // 1px hairline border
  divider: '#292933',
  border: '#292933',

  textPrimary: '#F5F5F7', // 18.04:1 contrast
  textSecondary: '#A1A1AA', // 7.15:1 contrast
  textTertiary: '#8E8EA0', // 5.70:1 contrast (AA Pass)
  textDisabled: '#71717A',

  bubbleUser: '#5450E5',
  bubbleAi: '#181924',

  codeBg: '#14141B',
  codeFg: '#E4E4E7',
  inlineCodeBg: '#1B1C26',

  shadow: '#000000',
  scrim: 'rgba(0, 0, 0, 0.75)',

  surfaceSubtle: '#0E0F17',
  borderSubtle: 'rgba(255, 255, 255, 0.08)',
  borderFocus: '#6366F1',
  accentGlow: 'rgba(99, 102, 241, 0.18)',
  brandViolet: '#A78BFA',
  brandCyan: '#22D3EE',
  gradientCard: ['#161824', '#11121C'],
  gradientHeader: ['#141522', '#0B0B0F'],
};
