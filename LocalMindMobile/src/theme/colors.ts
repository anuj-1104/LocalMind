/**
 * LocalMind Design System — Colors.
 * Defines a single source of truth with complete light & dark palettes.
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

  // Inputs & Glassmorphism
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
}

export const lightColors: ColorPalette = {
  primary: '#4338CA', // NotebookLM signature deep indigo
  onPrimary: '#FFFFFF',
  primaryContainer: '#EEF2FF', // Soft studio indigo container
  onPrimaryContainer: '#312E81',
  secondary: '#475569', // Clean slate
  onSecondary: '#FFFFFF',
  secondaryContainer: '#F1F5F9',
  onSecondaryContainer: '#1E293B',
  tertiary: '#0284C7', // Sky / Cyan
  accent: '#0284C7',

  error: '#DC2626',
  onError: '#FFFFFF',
  errorContainer: '#FEE2E2',
  onErrorContainer: '#7F1D1D',
  success: '#10B981',
  successContainer: '#ECFDF5',
  warning: '#F59E0B',
  warningContainer: '#FFFBEB',
  info: '#0284C7',

  background: '#F8FAFC', // Crisp clean studio paper
  onBackground: '#0F172A',
  surface: '#FFFFFF', // Pure card background
  surfaceElevated: '#FFFFFF',
  onSurface: '#0F172A',
  surfaceVariant: '#F1F5F9',
  onSurfaceVariant: '#334155',
  surfaceContainer: '#F8FAFC',
  surfaceContainerHigh: '#EEF2F6',
  card: '#FFFFFF',

  inputBg: '#FFFFFF',
  inputBorder: '#CBD5E1',
  inputBorderFocus: '#4338CA',
  glassBg: 'rgba(255, 255, 255, 0.85)',
  glassBorder: 'rgba(226, 232, 240, 0.8)',

  outline: '#94A3B8',
  outlineVariant: '#E2E8F0', // Hairline clean border
  divider: '#E2E8F0',
  border: '#E2E8F0',

  textPrimary: '#0F172A',
  textSecondary: '#475569',
  textTertiary: '#94A3B8',
  textDisabled: '#94A3B8',

  bubbleUser: '#4338CA',
  bubbleAi: '#F1F5F9',

  codeBg: '#0F172A',
  codeFg: '#C7D2FE',
  inlineCodeBg: '#EEF2FF',

  shadow: '#0F172A',
  scrim: 'rgba(15, 23, 42, 0.45)',
};

export const darkColors: ColorPalette = {
  primary: '#8585FF',            // Linear/Notion signature primary accent
  onPrimary: '#0B0B0F',
  primaryContainer: 'rgba(133, 133, 255, 0.14)', // Soft indigo tint
  onPrimaryContainer: '#E0E7FF',
  secondary: '#A78BFA',          // Refined purple secondary accent
  onSecondary: '#0B0B0F',
  secondaryContainer: 'rgba(167, 139, 250, 0.14)',
  onSecondaryContainer: '#F5F5F7',
  tertiary: '#38BDF8',           // Sky-400 accent
  accent: '#38BDF8',

  error: '#F87171',
  onError: '#0B0B0F',
  errorContainer: 'rgba(248, 113, 113, 0.15)',
  onErrorContainer: '#FCA5A5',
  success: '#34D399',
  successContainer: 'rgba(52, 211, 153, 0.14)',
  warning: '#FBBF24',
  warningContainer: 'rgba(245, 158, 11, 0.14)',
  info: '#38BDF8',

  background: '#0B0B0F',         // Production dark background
  onBackground: '#F5F5F7',
  surface: '#14141B',            // Card and container surface
  surfaceElevated: '#1B1C26',    // Elevated sheets, modals, popups
  onSurface: '#F5F5F7',
  surfaceVariant: '#1B1C26',     // Subtle filled sections
  onSurfaceVariant: '#A1A1AA',
  surfaceContainer: '#14141B',   // Drawer, bottom bar, persistent nav
  surfaceContainerHigh: '#1B1C26', // Highlighted cards / containers
  card: '#14141B',

  inputBg: '#14141B',
  inputBorder: '#292933',
  inputBorderFocus: '#8585FF',
  glassBg: 'rgba(20, 20, 27, 0.85)',
  glassBorder: 'rgba(255, 255, 255, 0.08)',

  outline: '#292933',
  outlineVariant: 'rgba(255, 255, 255, 0.08)',
  divider: '#292933',
  border: '#292933',

  textPrimary: '#F5F5F7',
  textSecondary: '#A1A1AA',
  textTertiary: '#71717A',
  textDisabled: '#71717A',

  bubbleUser: '#4F46E5',
  bubbleAi: '#131522',

  codeBg: '#14141B',
  codeFg: '#E4E4E7',
  inlineCodeBg: '#1B1C26',

  shadow: '#000000',
  scrim: 'rgba(0, 0, 0, 0.75)',
};
