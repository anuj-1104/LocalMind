/**
 * LocalMind AI — Smart Motion Physics Engine & Motion Tokens.
 * Optimized for react-native-reanimated 3 worklets running exclusively on the UI thread.
 * Complies with Apple Human Interface Guidelines and Linear-grade tactile responsiveness.
 */
import { Easing } from 'react-native';

export const motion = {
  /**
   * Purposeful timing durations (ms).
   * - instant: micro-toggles, state syncs
   * - fast: press scale, chip selections, hover rings
   * - base: card transitions, tab indicator slides, sheet snaps
   * - slow: modal reveals, fullscreen stack transitions
   * - entrance: initial screen hero reveals
   */
  duration: {
    instant: 100,
    fast: 150,
    base: 250,
    slow: 380,
    entrance: 450,
  },

  /**
   * Reanimated 3 withSpring() physics presets.
   * Runs natively on the UI thread worklet engine (60 FPS).
   */
  spring: {
    /** Snappy response for buttons, toggles, chips, and tactile press feedback */
    snappy: {
      damping: 22,
      stiffness: 280,
      mass: 0.8,
    },
    /** Gentle glide for bottom sheets, modal cards, and drawer reveals */
    gentle: {
      damping: 24,
      stiffness: 160,
      mass: 1.0,
    },
    /** Micro-bounce for unread badges, verification checkmarks, and success toasts */
    bouncy: {
      damping: 14,
      stiffness: 180,
      mass: 0.9,
    },
    /** Ultra-smooth easing for content fade transitions */
    subtle: {
      damping: 30,
      stiffness: 140,
      mass: 1.2,
    },
  },

  /**
   * Easing curves for standard withTiming() transitions.
   */
  easing: {
    standard: Easing.bezier(0.2, 0.0, 0.0, 1.0),
    decelerate: Easing.bezier(0.0, 0.0, 0.2, 1.0),
    accelerate: Easing.bezier(0.4, 0.0, 1.0, 1.0),
    spring: Easing.bezier(0.175, 0.885, 0.32, 1.15),
  },

  /**
   * Stagger step parameters for smooth list entrances.
   */
  stagger: {
    step: 45, // ms delay between each successive item
    maxItems: 8, // cap stagger delay to avoid long waits for large lists
  },

  /**
   * Standard press interaction values.
   */
  press: {
    activeScale: 0.96,
    subtleScale: 0.98,
    durationIn: 100,
    durationOut: 150,
  },
} as const;

export type MotionDuration = keyof typeof motion.duration;
export type MotionSpringPreset = keyof typeof motion.spring;

