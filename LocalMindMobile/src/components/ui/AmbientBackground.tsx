/**
 * AmbientBackground — Flagship Production Ambient Atmosphere Canvas.
 * Provides multi-layer depth for LocalMind:
 * - Base obsidian deep space (#08080E / #0B0F19 in dark mode, crisp #F8FAFC in light mode)
 * - Subtle ambient neural aurora in header/hero zone via LinearGradient
 * - Edge highlights and zero-glare soft lighting
 */
import React from 'react';
import {
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { useTheme } from '../../theme/useTheme';

export interface AmbientBackgroundProps {
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Optional override for aurora visibility (default: true) */
  showAurora?: boolean;
}

export const AmbientBackground: React.FC<AmbientBackgroundProps> = ({
  children,
  style,
  showAurora = true,
}) => {
  const theme = useTheme();
  const isDark = theme.dark;

  const baseBg = isDark ? '#0B0F19' : '#F8FAFC';

  const auroraColors = isDark
    ? ['rgba(99, 102, 241, 0.14)', 'rgba(168, 85, 247, 0.06)', 'transparent']
    : ['rgba(99, 102, 241, 0.08)', 'rgba(168, 85, 247, 0.03)', 'transparent'];

  return (
    <View style={[styles.container, { backgroundColor: baseBg }, style]}>
      {/* Top Ambient Neural Aurora */}
      {showAurora && (
        <View pointerEvents="none" style={styles.auroraContainer}>
          <LinearGradient
            colors={auroraColors}
            start={{ x: 0.5, y: 0 }}
            end={{ x: 0.5, y: 1 }}
            style={styles.auroraGradient}
          />
        </View>
      )}

      {children}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    position: 'relative',
  },
  auroraContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 380,
    overflow: 'hidden',
    zIndex: 0,
  },
  auroraGradient: {
    width: '100%',
    height: '100%',
  },
});
