/** Theme index — assembles a `Theme` from palette + design tokens + motion physics. */
import {darkColors, lightColors, type ColorPalette} from './colors';
import {fontFamily, fontSize, lineHeight, typography} from './typography';
import {radius, spacing, layout, touchTarget, elevation} from './spacing';
import {animation} from './animation';
import {motion} from './motion';
import {tokens} from './tokens';

export interface Theme {
  colors: ColorPalette;
  typography: typeof fontFamily;
  fontSize: typeof fontSize;
  lineHeight: typeof lineHeight;
  spacing: typeof spacing;
  radius: typeof radius;
  layout: typeof layout;
  touchTarget: typeof touchTarget;
  animation: typeof animation;
  motion: typeof motion;
  tokens: typeof tokens;
  dark: boolean;
}

export function buildTheme(dark: boolean): Theme {
  const colors: ColorPalette = dark ? darkColors : lightColors;
  return {
    colors,
    typography: fontFamily,
    fontSize,
    lineHeight,
    spacing,
    radius,
    layout,
    touchTarget,
    animation,
    motion,
    tokens,
    dark,
  };
}

export const lightTheme: Theme = buildTheme(false);
export const darkTheme: Theme = buildTheme(true);

export type {ColorPalette};
export {
  lightColors,
  darkColors,
  fontFamily,
  fontSize,
  lineHeight,
  typography,
  radius,
  spacing,
  layout,
  touchTarget,
  elevation,
  animation,
  motion,
  tokens,
};
