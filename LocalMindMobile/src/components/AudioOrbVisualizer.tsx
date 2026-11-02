/**
 * AudioOrbVisualizer — Luminous Cosmic Nebula & Fluid Voice Assistant Orb.
 * Faithfully reproduces the modern ethereal purple smoky vortex visualizer:
 *  - Multi-layered counter-rotating nebula smoke filaments
 *  - Deep smoky vortex with luminous outer crests and mystic center cavity
 *  - Dynamic state responsiveness: idle, listening, thinking, speaking
 *  - Sound wave acoustic ripple expansions during speech and recognition
 *  - 100% GPU-accelerated with native driver transforms for fluid 60 FPS
 */
import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
  StyleSheet,
  View,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';

export type AudioOrbState = 'idle' | 'listening' | 'thinking' | 'speaking';

export interface AudioOrbVisualizerProps {
  state?: AudioOrbState;
  size?: number;
}

export const AudioOrbVisualizer: React.FC<AudioOrbVisualizerProps> = ({
  state = 'idle',
  size = 240,
}) => {
  // Core scale & pulse
  const coreScale = useRef(new Animated.Value(1)).current;

  // Counter-rotating nebula smoke layers
  const rotateClockwise = useRef(new Animated.Value(0)).current;
  const rotateCounter = useRef(new Animated.Value(0)).current;
  const rotateThird = useRef(new Animated.Value(0)).current;

  // Organic fluid breathing & undulating scales
  const fluidScale1 = useRef(new Animated.Value(1)).current;
  const fluidScale2 = useRef(new Animated.Value(1)).current;

  // Acoustic ripple sound rings
  const ripple1 = useRef(new Animated.Value(0.85)).current;
  const ripple1Opacity = useRef(new Animated.Value(0)).current;
  const ripple2 = useRef(new Animated.Value(0.85)).current;
  const ripple2Opacity = useRef(new Animated.Value(0)).current;

  // 1. Continuous organic rotation loops
  useEffect(() => {
    const clockwiseLoop = Animated.loop(
      Animated.timing(rotateClockwise, {
        toValue: 1,
        duration: 16000,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    clockwiseLoop.start();

    const counterLoop = Animated.loop(
      Animated.timing(rotateCounter, {
        toValue: 1,
        duration: 11000,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    counterLoop.start();

    const thirdLoop = Animated.loop(
      Animated.timing(rotateThird, {
        toValue: 1,
        duration: 7500,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    thirdLoop.start();

    return () => {
      clockwiseLoop.stop();
      counterLoop.stop();
      thirdLoop.stop();
    };
  }, [rotateClockwise, rotateCounter, rotateThird]);

  // 2. Continuous ambient fluid breathing
  useEffect(() => {
    const fluid1Loop = Animated.loop(
      Animated.sequence([
        Animated.timing(fluidScale1, {
          toValue: 1.07,
          duration: 3400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(fluidScale1, {
          toValue: 0.94,
          duration: 3400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    fluid1Loop.start();

    const fluid2Loop = Animated.loop(
      Animated.sequence([
        Animated.timing(fluidScale2, {
          toValue: 0.93,
          duration: 2800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(fluidScale2, {
          toValue: 1.08,
          duration: 2800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    fluid2Loop.start();

    return () => {
      fluid1Loop.stop();
      fluid2Loop.stop();
    };
  }, [fluidScale1, fluidScale2]);

  // 3. Dynamic state transitions: idle, listening, thinking, speaking
  useEffect(() => {
    let activeAnim: Animated.CompositeAnimation | null = null;
    let rippleLoop: Animated.CompositeAnimation | null = null;

    if (state === 'listening') {
      // Energetic acoustic pulsing
      activeAnim = Animated.loop(
        Animated.sequence([
          Animated.timing(coreScale, {
            toValue: 1.15,
            duration: 600,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(coreScale, {
            toValue: 0.96,
            duration: 600,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ]),
      );
      activeAnim.start();

      // Expanding outward acoustic sound ripples
      rippleLoop = Animated.loop(
        Animated.parallel([
          Animated.sequence([
            Animated.parallel([
              Animated.timing(ripple1, {
                toValue: 1.55,
                duration: 1300,
                easing: Easing.out(Easing.ease),
                useNativeDriver: true,
              }),
              Animated.sequence([
                Animated.timing(ripple1Opacity, {
                  toValue: 0.55,
                  duration: 200,
                  useNativeDriver: true,
                }),
                Animated.timing(ripple1Opacity, {
                  toValue: 0,
                  duration: 1100,
                  useNativeDriver: true,
                }),
              ]),
            ]),
            Animated.timing(ripple1, { toValue: 0.85, duration: 0, useNativeDriver: true }),
          ]),
          Animated.sequence([
            Animated.delay(450),
            Animated.parallel([
              Animated.timing(ripple2, {
                toValue: 1.55,
                duration: 1300,
                easing: Easing.out(Easing.ease),
                useNativeDriver: true,
              }),
              Animated.sequence([
                Animated.timing(ripple2Opacity, {
                  toValue: 0.45,
                  duration: 200,
                  useNativeDriver: true,
                }),
                Animated.timing(ripple2Opacity, {
                  toValue: 0,
                  duration: 1100,
                  useNativeDriver: true,
                }),
              ]),
            ]),
            Animated.timing(ripple2, { toValue: 0.85, duration: 0, useNativeDriver: true }),
          ]),
        ]),
      );
      rippleLoop.start();
    } else if (state === 'speaking') {
      // Speech rhythm
      activeAnim = Animated.loop(
        Animated.sequence([
          Animated.timing(coreScale, {
            toValue: 1.18,
            duration: 440,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
          Animated.timing(coreScale, {
            toValue: 1.02,
            duration: 380,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
          Animated.timing(coreScale, {
            toValue: 1.22,
            duration: 480,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
          Animated.timing(coreScale, {
            toValue: 0.98,
            duration: 420,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
        ]),
      );
      activeAnim.start();

      rippleLoop = Animated.loop(
        Animated.sequence([
          Animated.parallel([
            Animated.timing(ripple1, {
              toValue: 1.45,
              duration: 1000,
              easing: Easing.out(Easing.ease),
              useNativeDriver: true,
            }),
            Animated.sequence([
              Animated.timing(ripple1Opacity, {
                toValue: 0.6,
                duration: 180,
                useNativeDriver: true,
              }),
              Animated.timing(ripple1Opacity, {
                toValue: 0,
                duration: 820,
                useNativeDriver: true,
              }),
            ]),
          ]),
          Animated.timing(ripple1, { toValue: 0.85, duration: 0, useNativeDriver: true }),
        ]),
      );
      rippleLoop.start();
    } else if (state === 'thinking') {
      // Rapid harmonic shimmer
      activeAnim = Animated.loop(
        Animated.sequence([
          Animated.timing(coreScale, {
            toValue: 1.08,
            duration: 320,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
          Animated.timing(coreScale, {
            toValue: 0.94,
            duration: 320,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
        ]),
      );
      activeAnim.start();
    } else {
      // Idle gentle ambient breathing
      activeAnim = Animated.loop(
        Animated.sequence([
          Animated.timing(coreScale, {
            toValue: 1.04,
            duration: 2500,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
          Animated.timing(coreScale, {
            toValue: 0.96,
            duration: 2500,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
        ]),
      );
      activeAnim.start();
    }

    return () => {
      activeAnim?.stop();
      rippleLoop?.stop();
      ripple1Opacity.setValue(0);
      ripple2Opacity.setValue(0);
    };
  }, [coreScale, ripple1, ripple1Opacity, ripple2, ripple2Opacity, state]);

  // Rotational interpolations
  const spinClockwise = rotateClockwise.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const spinCounter = rotateCounter.interpolate({
    inputRange: [0, 1],
    outputRange: ['360deg', '0deg'],
  });

  const spinThird = rotateThird.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const halfSize = size / 2;
  const outerSwirlSize = size * 0.96;
  const midSmokeSize = size * 0.82;
  const innerFilamentSize = size * 0.70;
  const centerCavitySize = size * 0.44;

  return (
    <View style={[styles.container, { width: size, height: size }]}>
      {/* ── Ambient Radial Ethereal Halo (Diffused glow) ── */}
      <View
        style={[
          styles.ambientHalo,
          {
            width: size * 1.3,
            height: size * 1.3,
            borderRadius: (size * 1.3) / 2,
          },
        ]}
      />

      {/* ── Acoustic Ripple 1 (Sound Waves) ── */}
      <Animated.View
        style={[
          styles.rippleRing,
          {
            width: size,
            height: size,
            borderRadius: halfSize,
            opacity: ripple1Opacity,
            transform: [{ scale: ripple1 }],
          },
        ]}
      />

      {/* ── Acoustic Ripple 2 (Sound Waves) ── */}
      <Animated.View
        style={[
          styles.rippleRing,
          {
            width: size,
            height: size,
            borderRadius: halfSize,
            opacity: ripple2Opacity,
            transform: [{ scale: ripple2 }],
          },
        ]}
      />

      {/* ── Outer Undulating Nebula Smoke Layer (Clockwise) ── */}
      <Animated.View
        style={[
          styles.nebulaSwirl,
          {
            width: outerSwirlSize,
            height: outerSwirlSize,
            borderRadius: outerSwirlSize / 2,
            transform: [{ rotate: spinClockwise }, { scale: fluidScale1 }],
          },
        ]}>
        <LinearGradient
          colors={[
            'rgba(192, 132, 252, 0.45)',
            'rgba(147, 51, 234, 0.15)',
            'rgba(168, 85, 247, 0.50)',
            'rgba(126, 34, 206, 0.10)',
          ]}
          start={{ x: 0.1, y: 0.1 }}
          end={{ x: 0.9, y: 0.9 }}
          style={StyleSheet.absoluteFillObject}
        />
      </Animated.View>

      {/* ── Mid Ethereal Smoke Filaments Layer (Counter Clockwise) ── */}
      <Animated.View
        style={[
          styles.nebulaSwirl,
          {
            width: midSmokeSize,
            height: midSmokeSize,
            borderRadius: midSmokeSize / 2,
            borderWidth: 2,
            borderColor: 'rgba(216, 180, 254, 0.45)',
            transform: [{ rotate: spinCounter }, { scale: fluidScale2 }],
          },
        ]}>
        <LinearGradient
          colors={[
            'rgba(168, 85, 247, 0.55)',
            'rgba(124, 58, 237, 0.20)',
            'rgba(233, 213, 255, 0.48)',
            'rgba(109, 40, 217, 0.25)',
          ]}
          start={{ x: 0.85, y: 0.15 }}
          end={{ x: 0.15, y: 0.85 }}
          style={StyleSheet.absoluteFillObject}
        />
      </Animated.View>

      {/* ── Inner Swirling Smoke Wisps Layer ── */}
      <Animated.View
        style={[
          styles.nebulaSwirl,
          {
            width: innerFilamentSize,
            height: innerFilamentSize,
            borderRadius: innerFilamentSize / 2,
            borderWidth: 1.5,
            borderColor: 'rgba(192, 132, 252, 0.60)',
            transform: [{ rotate: spinThird }],
          },
        ]}>
        <LinearGradient
          colors={[
            'rgba(216, 180, 254, 0.60)',
            'rgba(147, 51, 234, 0.30)',
            'rgba(168, 85, 247, 0.65)',
            'rgba(192, 132, 252, 0.25)',
          ]}
          start={{ x: 0.2, y: 0.8 }}
          end={{ x: 0.8, y: 0.2 }}
          style={StyleSheet.absoluteFillObject}
        />
      </Animated.View>

      {/* ── Center Nebula Cavity / Deep Eye (Matches the reference image) ── */}
      <Animated.View
        style={[
          styles.centerCavity,
          {
            width: centerCavitySize,
            height: centerCavitySize,
            borderRadius: centerCavitySize / 2,
            transform: [{ scale: coreScale }],
          },
        ]}>
        <LinearGradient
          colors={['#1E1035', '#2E1552', '#4C1D95']}
          start={{ x: 0.2, y: 0.2 }}
          end={{ x: 0.8, y: 0.8 }}
          style={[styles.cavityGradient, { borderRadius: centerCavitySize / 2 }]}>
          {/* Inner subtle glow lens reflection */}
          <View
            style={[
              styles.cavityLens,
              {
                width: centerCavitySize * 0.45,
                height: centerCavitySize * 0.45,
                borderRadius: (centerCavitySize * 0.45) / 2,
                top: centerCavitySize * 0.15,
                left: centerCavitySize * 0.18,
              },
            ]}
          />
        </LinearGradient>
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  ambientHalo: {
    position: 'absolute',
    backgroundColor: 'rgba(147, 51, 234, 0.20)',
  },
  rippleRing: {
    position: 'absolute',
    borderWidth: 1.5,
    borderColor: 'rgba(192, 132, 252, 0.45)',
  },
  nebulaSwirl: {
    position: 'absolute',
    overflow: 'hidden',
  },
  centerCavity: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'rgba(168, 85, 247, 0.45)',
  },
  cavityGradient: {
    width: '100%',
    height: '100%',
    overflow: 'hidden',
  },
  cavityLens: {
    position: 'absolute',
    backgroundColor: 'rgba(216, 180, 254, 0.35)',
  },
});
