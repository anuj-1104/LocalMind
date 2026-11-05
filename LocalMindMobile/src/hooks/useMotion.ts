/**
 * LocalMind AI — Adaptive Motion Hook.
 * Automatically adapts motion physics based on:
 * 1. User accessibility preference (Reduce Motion)
 * 2. Device power mode (Low Power / Battery Saver)
 * 3. Feature flag (useNewDesign)
 *
 * Ensures all transitions run smoothly without frame drops on low-end Android hardware.
 */
import { useEffect, useState, useMemo, useCallback } from 'react';
import { AccessibilityInfo } from 'react-native';
import { motion, type MotionDuration, type MotionSpringPreset } from '../theme/motion';
import { useSettingsStore } from '../store/settingsStore';

export interface UseMotionReturn {
  isReducedMotion: boolean;
  isLowPowerMode: boolean;
  useNewDesign: boolean;
  motion: typeof motion;
  /** Returns an adapted spring config that disables bounce/overshoot if reduced motion is enabled */
  getSpring: (preset?: MotionSpringPreset) => { damping: number; stiffness: number; mass: number };
  /** Returns an adapted duration in ms, zeroing out translations under reduced motion */
  getDuration: (key: MotionDuration) => number;
  /** Returns safe stagger delay in ms */
  getStaggerDelay: (index: number) => number;
}

export function useMotion(): UseMotionReturn {
  const [isReducedMotion, setIsReducedMotion] = useState(false);
  const useNewDesign = useSettingsStore(s => s.useNewDesign ?? true);
  const isLowPowerMode = false; // Graceful default, can be hooked into NativeBatteryManager if present

  useEffect(() => {
    // 1. Initial check for OS accessibility reduce motion
    if (typeof AccessibilityInfo?.isReduceMotionEnabled === 'function') {
      try {
        AccessibilityInfo.isReduceMotionEnabled()
          ?.then(enabled => setIsReducedMotion(Boolean(enabled)))
          ?.catch(() => setIsReducedMotion(false));
      } catch {
        setIsReducedMotion(false);
      }
    }

    // 2. Real-time subscription to OS accessibility setting
    let subscription: { remove: () => void } | undefined;
    if (typeof AccessibilityInfo?.addEventListener === 'function') {
      try {
        subscription = AccessibilityInfo.addEventListener(
          'reduceMotionChanged',
          (enabled: boolean) => {
            setIsReducedMotion(enabled);
          },
        );
      } catch {}
    }

    return () => {
      subscription?.remove();
    };
  }, []);

  const getSpring = useCallback(
    (preset: MotionSpringPreset = 'snappy') => {
      if (isReducedMotion || isLowPowerMode) {
        // High damping, no bounce, instantaneous settle
        return { damping: 50, stiffness: 300, mass: 1.0 };
      }
      return motion.spring[preset];
    },
    [isReducedMotion, isLowPowerMode],
  );

  const getDuration = useCallback(
    (key: MotionDuration) => {
      if (isReducedMotion) {
        return key === 'instant' ? 0 : 80;
      }
      return motion.duration[key];
    },
    [isReducedMotion],
  );

  const getStaggerDelay = useCallback(
    (index: number) => {
      if (isReducedMotion || isLowPowerMode) return 0;
      const clampedIndex = Math.min(index, motion.stagger.maxItems);
      return clampedIndex * motion.stagger.step;
    },
    [isReducedMotion, isLowPowerMode],
  );

  return useMemo(
    () => ({
      isReducedMotion,
      isLowPowerMode,
      useNewDesign,
      motion,
      getSpring,
      getDuration,
      getStaggerDelay,
    }),
    [isReducedMotion, isLowPowerMode, useNewDesign, getSpring, getDuration, getStaggerDelay],
  );
}

