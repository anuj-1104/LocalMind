/** LocalMind Design System — Spacing, radii, layout & elevation. */

export const spacing = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  '2xl': 24,
  '3xl': 32,
  '4xl': 40,
} as const;

export type SpacingKey = keyof typeof spacing;

export const radius = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  full: 999,
  small: 8,
  medium: 12,
  large: 16,
  extraLarge: 20,
  pill: 999,
} as const;

/** Touch-target size guidance (Material: >= 48dp). */
export const touchTarget = {
  min: 44,
  recommended: 48,
} as const;

export const layout = {
  screenPadding: spacing.lg,
  cardGutter: spacing.md,
  maxContentWidth: 560,
  bottomNavHeight: 64,
} as const;

export interface Elevation {
  shadowColor: string;
  shadowOffset: {width: number; height: number};
  shadowOpacity: number;
  shadowRadius: number;
  elevation: number;
}

export function elevation(level: 0 | 1 | 2 | 3 = 1, shadowColor = '#000000'): Elevation {
  const map: Record<number, Elevation> = {
    0: {shadowColor, shadowOffset: {width: 0, height: 0}, shadowOpacity: 0, shadowRadius: 0, elevation: 0},
    1: {shadowColor, shadowOffset: {width: 0, height: 1}, shadowOpacity: 0.08, shadowRadius: 3, elevation: 2},
    2: {shadowColor, shadowOffset: {width: 0, height: 2}, shadowOpacity: 0.1, shadowRadius: 6, elevation: 4},
    3: {shadowColor, shadowOffset: {width: 0, height: 4}, shadowOpacity: 0.14, shadowRadius: 10, elevation: 8},
  };
  return map[level];
}
