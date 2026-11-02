/**
 * Lightweight, dependency-free speed slider (0.5x–2.0x) with a highlighted
 * "recommended" zone (0.8x–1.2x) where the TTS voice stays most natural.
 * Built on core PanResponder — no native module, works with Metro reload.
 */
import React, {useCallback, useRef, useState} from 'react';
import {
  I18nManager,
  LayoutChangeEvent,
  PanResponder,
  StyleSheet,
  View,
} from 'react-native';
import {useTheme} from '../theme/useTheme';
import {radius, spacing} from '../theme/spacing';

const THUMB_SIZE = 22;
const TRACK_HEIGHT = 4;

interface SpeedSliderProps {
  /** Current speed multiplier (e.g. 1.0). */
  value: number;
  min?: number;
  max?: number;
  step?: number;
  recommendedMin?: number;
  recommendedMax?: number;
  /** Fires continuously while dragging (visual preview). */
  onValueChange: (value: number) => void;
  /** Fires once when the gesture ends (persist here). */
  onSlidingComplete?: (value: number) => void;
}

export function SpeedSlider({
  value,
  min = 0.5,
  max = 2.0,
  step = 0.05,
  recommendedMin = 0.8,
  recommendedMax = 1.2,
  onValueChange,
  onSlidingComplete,
}: SpeedSliderProps) {
  const theme = useTheme();
  const {colors} = theme;
  const [trackWidth, setTrackWidthState] = useState(0);
  // Live values for the PanResponder closures (created once on first render)
  const trackWidthRef = useRef(0);
  const handlers = useRef({value, onValueChange, onSlidingComplete, min, max, step});
  handlers.current = {value, onValueChange, onSlidingComplete, min, max, step};

  const handleLayout = useCallback((e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    trackWidthRef.current = w;
    setTrackWidthState(w);
  }, []);

  /** Converts a touch x (relative to the container) into a snapped speed. */
  const valueFromX = (x: number): number | null => {
    const w = trackWidthRef.current;
    if (w <= 0) return null;
    const {min: lo, max: hi, step: st} = handlers.current;
    const usable = Math.max(1, w - THUMB_SIZE);
    const offset = Math.min(Math.max(x - THUMB_SIZE / 2, 0), usable);
    const raw = lo + (offset / usable) * (hi - lo);
    const snapped = Math.round(raw / st) * st;
    return Math.round(Math.min(Math.max(snapped, lo), hi) * 100) / 100;
  };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: evt => {
        const next = valueFromX(evt.nativeEvent.locationX);
        if (next !== null) handlers.current.onValueChange(next);
      },
      onPanResponderMove: evt => {
        const next = valueFromX(evt.nativeEvent.locationX);
        if (next !== null) handlers.current.onValueChange(next);
      },
      onPanResponderRelease: () => {
        handlers.current.onSlidingComplete?.(handlers.current.value);
      },
      onPanResponderTerminate: () => {
        // Gesture stolen (e.g. by a parent ScrollView) — still commit.
        handlers.current.onSlidingComplete?.(handlers.current.value);
      },
    }),
  ).current;

  const usable = Math.max(1, trackWidth - THUMB_SIZE);
  const fraction = Math.min(
    Math.max((value - min) / (max - min), 0),
    1,
  );
  const thumbX = usable * fraction;
  const recLeft = usable * ((recommendedMin - min) / (max - min)) + THUMB_SIZE / 2;
  const recWidth = Math.max(
    0,
    usable * ((recommendedMax - recommendedMin) / (max - min)),
  );

  return (
    <View
      style={styles.container}
      onLayout={handleLayout}
      {...panResponder.panHandlers}
      accessibilityRole="adjustable"
      accessibilityValue={{min, max, now: value}}>
      {/* Track */}
      <View
        style={[styles.track, {backgroundColor: colors.surfaceContainerHigh}]}
      />
      {/* Recommended natural-voice zone (0.8x–1.2x) */}
      {trackWidth > 0 && (
        <View
          pointerEvents="none"
          style={[
            styles.recommendedZone,
            {
              left: I18nManager.isRTL ? undefined : recLeft,
              right: I18nManager.isRTL ? recLeft : undefined,
              width: recWidth,
              backgroundColor: colors.primaryContainer,
            },
          ]}
        />
      )}
      {/* Filled portion */}
      <View
        pointerEvents="none"
        style={[
          styles.fill,
          {
            width: thumbX + THUMB_SIZE / 2,
            backgroundColor: colors.primary,
          },
        ]}
      />
      {/* Thumb */}
      {trackWidth > 0 && (
        <View
          pointerEvents="none"
          style={[
            styles.thumb,
            {
              left: I18nManager.isRTL ? undefined : thumbX,
              right: I18nManager.isRTL ? thumbX : undefined,
              backgroundColor: colors.primary,
            },
          ]}
        />
      )}
    </View>
  );
}

/** Short human-readable descriptor for a speed multiplier. */
export function speedDescriptor(value: number): string {
  if (value < 0.75) return 'Very Slow';
  if (value < 0.95) return 'Relaxed';
  if (value <= 1.05) return 'Normal';
  if (value <= 1.2) return 'Brisk';
  if (value <= 1.5) return 'Fast';
  return 'Very Fast';
}

const styles = StyleSheet.create({
  container: {
    height: 36,
    justifyContent: 'center',
    marginTop: spacing.sm,
  },
  track: {
    position: 'absolute',
    top: 16,
    left: THUMB_SIZE / 2,
    right: THUMB_SIZE / 2,
    height: TRACK_HEIGHT,
    borderRadius: TRACK_HEIGHT / 2,
  },
  recommendedZone: {
    position: 'absolute',
    top: 13,
    height: 10,
    borderRadius: radius.sm,
  },
  fill: {
    position: 'absolute',
    top: 16,
    left: THUMB_SIZE / 2,
    height: TRACK_HEIGHT,
    borderRadius: TRACK_HEIGHT / 2,
  },
  thumb: {
    position: 'absolute',
    top: 7,
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: THUMB_SIZE / 2,
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 1},
    shadowOpacity: 0.25,
    shadowRadius: 2,
  },
});