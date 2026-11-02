import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { AppText } from '../AppText';
import { Icon } from '../Icon';
import { useTheme } from '../../theme/useTheme';

interface TypingIndicatorProps {
  label?: string;
  color?: string;
}

/**
 * Modern AI Shimmer Skeleton thinking indicator.
 * Displays a glowing intelligence beacon and 3 smooth staggered skeleton shimmer bars
 * running entirely on the native animation driver (60 FPS).
 */
export const TypingIndicator: React.FC<TypingIndicatorProps> = ({
  label = 'Retrieving document intelligence...',
}) => {
  const theme = useTheme();
  const { colors, dark } = theme;

  const headerOpacity = useRef(new Animated.Value(0.4)).current;
  const shimmer1 = useRef(new Animated.Value(0.25)).current;
  const shimmer2 = useRef(new Animated.Value(0.25)).current;
  const shimmer3 = useRef(new Animated.Value(0.25)).current;

  useEffect(() => {
    // Header subtle breathing
    const headerLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(headerOpacity, { toValue: 1.0, duration: 700, useNativeDriver: true }),
        Animated.timing(headerOpacity, { toValue: 0.35, duration: 700, useNativeDriver: true }),
      ]),
    );

    // Staggered light shimmer wave across skeleton bars
    const createShimmer = (anim: Animated.Value, delay: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(anim, { toValue: 0.85, duration: 550, useNativeDriver: true }),
          Animated.timing(anim, { toValue: 0.2, duration: 550, useNativeDriver: true }),
        ]),
      );

    const loop1 = createShimmer(shimmer1, 0);
    const loop2 = createShimmer(shimmer2, 180);
    const loop3 = createShimmer(shimmer3, 360);

    headerLoop.start();
    loop1.start();
    loop2.start();
    loop3.start();

    return () => {
      headerLoop.stop();
      loop1.stop();
      loop2.stop();
      loop3.stop();
    };
  }, [headerOpacity, shimmer1, shimmer2, shimmer3]);

  const skeletonColor = dark ? '#2A3347' : '#E2E8F0';

  return (
    <View style={styles.container}>
      {/* Intelligence Status Pill */}
      <Animated.View style={[styles.headerRow, { opacity: headerOpacity }]}>
        <View style={[styles.sparkleDot, { backgroundColor: colors.primary }]}>
          <Icon name="creation" size={11} color="#FFFFFF" />
        </View>
        <AppText size={12} weight="semibold" color={colors.primary} style={styles.headerText}>
          {label}
        </AppText>
      </Animated.View>

      {/* Modern Shimmer Skeleton Wave */}
      <View style={styles.skeletonContainer}>
        <Animated.View
          style={[
            styles.skeletonBar,
            {
              width: '88%',
              backgroundColor: skeletonColor,
              opacity: shimmer1,
            },
          ]}
        />
        <Animated.View
          style={[
            styles.skeletonBar,
            {
              width: '72%',
              backgroundColor: skeletonColor,
              opacity: shimmer2,
            },
          ]}
        />
        <Animated.View
          style={[
            styles.skeletonBar,
            {
              width: '46%',
              backgroundColor: skeletonColor,
              opacity: shimmer3,
            },
          ]}
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingVertical: 8,
    paddingHorizontal: 2,
    width: '100%',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  sparkleDot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 7,
  },
  headerText: {
    letterSpacing: 0.2,
  },
  skeletonContainer: {
    gap: 7,
    width: '100%',
  },
  skeletonBar: {
    height: 11,
    borderRadius: 6,
  },
});

