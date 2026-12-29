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
  primary: '#6366F1', // Luminous slate-compatible indigo (accessible on #0B0F19 / #0F172A & white text)
  onPrimary: '#FFFFFF',
  primaryContainer: 'rgba(99, 102, 241, 0.22)',
  onPrimaryContainer: '#E0E7FF',
  secondary: '#94A3B8',
  onSecondary: '#0F172A',
  secondaryContainer: '#1E293B',
  onSecondaryContainer: '#F1F5F9',
  tertiary: '#38BDF8',
  accent: '#6366F1',

  error: '#EF4444',
  onError: '#FFFFFF',
  errorContainer: 'rgba(239, 68, 68, 0.15)',
  onErrorContainer: '#FCA5A5',
  success: '#10B981',
  successContainer: 'rgba(16, 185, 129, 0.15)',
  warning: '#FBBF24',
  warningContainer: 'rgba(251, 191, 36, 0.15)',
  onWarning: '#0B0F19',
  info: '#38BDF8',

  background: '#0B0F19', // Sleek dark slate background
  onBackground: '#F8FAFC',
  surface: '#0F172A', // Elevated slate card surface
  surfaceElevated: '#1E293B', // Elevated modals, sheets & nested surfaces
  onSurface: '#F8FAFC',
  surfaceVariant: '#1E293B',
  onSurfaceVariant: '#CBD5E1',
  surfaceContainer: '#0F172A',
  surfaceContainerHigh: '#1E293B',
  card: '#0F172A',

  inputBg: '#0F172A',
  inputBorder: 'rgba(255, 255, 255, 0.12)',
  inputBorderFocus: '#6366F1',
  glassBg: '#1E293B',
  glassBorder: 'rgba(255, 255, 255, 0.08)',

  outline: 'rgba(255, 255, 255, 0.14)',
  outlineVariant: 'rgba(255, 255, 255, 0.08)',
  divider: 'rgba(255, 255, 255, 0.08)',
  border: 'rgba(255, 255, 255, 0.08)',

  textPrimary: '#F8FAFC',
  textSecondary: '#CBD5E1',
  textTertiary: '#94A3B8',
  textDisabled: '#64748B',

  bubbleUser: '#4F46E5',
  bubbleAi: '#1E293B',

  codeBg: '#0B0F19',
  codeFg: '#E2E8F0',
  inlineCodeBg: '#1E293B',

  shadow: '#000000',
  scrim: 'rgba(0, 0, 0, 0.75)',

  surfaceSubtle: '#0E0F17',
  borderSubtle: 'rgba(255, 255, 255, 0.08)',
  borderFocus: '#6366F1',
  accentGlow: 'rgba(99, 102, 241, 0.18)',
  brandViolet: '#A78BFA',
  brandCyan: '#22D3EE',
  gradientCard: ['#1E293B', '#0F172A'],
  gradientHeader: ['#0F172A', '#0B0F19'],
};
