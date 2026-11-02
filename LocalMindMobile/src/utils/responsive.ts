/**
 * LocalMind AI — Responsive Layout & Dynamic Scaling Utility.
 * Provides device-adaptive scaling based on standard mobile baseline (375 x 812 dp).
 * Fully responsive for compact phones (<360dp), standard phones, foldables, and tablets (>=700dp).
 */
import { Dimensions, PixelRatio, useWindowDimensions } from 'react-native';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

// Baseline guideline sizes based on standard mobile screen (iPhone X / Modern Android)
const GUIDELINE_BASE_WIDTH = 375;
const GUIDELINE_BASE_HEIGHT = 812;

/**
 * Linear horizontal scale based on screen width.
 */
export function scale(size: number): number {
  return (SCREEN_WIDTH / GUIDELINE_BASE_WIDTH) * size;
}

/**
 * Linear vertical scale based on screen height.
 */
export function verticalScale(size: number): number {
  return (SCREEN_HEIGHT / GUIDELINE_BASE_HEIGHT) * size;
}

/**
 * Moderate scale with configurable damping factor (default 0.5).
 * Ideal for fonts, paddings, and button heights to avoid excessive scaling on tablets.
 */
export function moderateScale(size: number, factor: number = 0.5): number {
  return size + (scale(size) - size) * factor;
}

/**
 * Returns pixel-perfect dimension mapped to the device pixel ratio.
 */
export function pixelRatioSnap(size: number): number {
  return PixelRatio.roundToNearestPixel(size);
}

/**
 * Tablet breakpoint indicator (width >= 700dp or shortest side >= 600dp).
 */
export const IS_TABLET = SCREEN_WIDTH >= 700 || Math.min(SCREEN_WIDTH, SCREEN_HEIGHT) >= 600;

/**
 * Small device indicator (width < 360dp).
 */
export const IS_SMALL_DEVICE = SCREEN_WIDTH < 360;

/**
 * Dynamic React Hook for reactive dimension changes (screen rotation, foldables, split-screen).
 */
export function useResponsive() {
  const { width, height } = useWindowDimensions();
  const isTablet = width >= 700 || Math.min(width, height) >= 600;
  const isSmallDevice = width < 360;
  const isLandscape = width > height;

  const dynamicScale = (size: number) => (width / GUIDELINE_BASE_WIDTH) * size;
  const dynamicVerticalScale = (size: number) => (height / GUIDELINE_BASE_HEIGHT) * size;
  const dynamicModerateScale = (size: number, factor: number = 0.5) =>
    size + (dynamicScale(size) - size) * factor;

  const contentMaxWidth = isTablet ? 720 : 560;

  return {
    width,
    height,
    isTablet,
    isSmallDevice,
    isLandscape,
    contentMaxWidth,
    scale: dynamicScale,
    verticalScale: dynamicVerticalScale,
    moderateScale: dynamicModerateScale,
  };
}

