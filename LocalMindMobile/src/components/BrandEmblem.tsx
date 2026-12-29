/**
 * BrandEmblem — Unified high-fidelity vector emblem for LocalMind.
 * Replaces raster PNG artifacts with a crisp, multi-stop gradient squircle,
 * vectorized brain emblem, and optional ambient glow.
 */
import React from 'react';
import { Image, StyleSheet, View, type ViewStyle } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { AppText } from './AppText';
import { useTheme } from '../theme/useTheme';

export interface BrandEmblemProps {
  size?: number | 'sm' | 'md' | 'lg' | 'xl';
  showText?: boolean;
  subtitle?: string;
  glow?: boolean;
  style?: ViewStyle;
}

export const BrandEmblem: React.FC<BrandEmblemProps> = ({
  size = 'md',
  showText = false,
  subtitle,
  glow = false,
  style,
}) => {
  const { colors, dark } = useTheme();

  let boxSize = 40;
  let iconSize = 22;
  let cornerRadius = 12;

  if (typeof size === 'number') {
    boxSize = size;
    iconSize = Math.round(size * 0.55);
    cornerRadius = Math.round(size * 0.3);
  } else {
    switch (size) {
      case 'sm':
        boxSize = 28;
        iconSize = 16;
        cornerRadius = 8;
        break;
      case 'md':
        boxSize = 40;
        iconSize = 22;
        cornerRadius = 12;
        break;
      case 'lg':
        boxSize = 54;
        iconSize = 30;
        cornerRadius = 16;
        break;
      case 'xl':
        boxSize = 72;
        iconSize = 40;
        cornerRadius = 22;
        break;
    }
  }

  const badge = (
    <View
      style={[
        styles.badgeContainer,
        glow && {
          shadowColor: '#6366F1',
          shadowOffset: { width: 0, height: 4 },
          shadowOpacity: dark ? 0.45 : 0.25,
          shadowRadius: 10,
          elevation: 6,
        },
      ]}>
      <LinearGradient
        colors={['#6366F1', '#8B5CF6', '#4F46E5']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[
          styles.gradientBox,
          {
            width: boxSize,
            height: boxSize,
            borderRadius: cornerRadius,
            borderColor: dark ? 'rgba(255, 255, 255, 0.18)' : 'rgba(99, 102, 241, 0.25)',
          },
        ]}>
        <Image
          source={require('../assets/app_logo_white.png')}
          style={{ width: iconSize, height: iconSize }}
          resizeMode="contain"
          accessibilityRole="image"
          accessibilityLabel="LocalMind Official Logo"
        />
      </LinearGradient>
    </View>
  );

  if (!showText) {
    return <View style={style}>{badge}</View>;
  }

  return (
    <View style={[styles.fullRow, style]}>
      {badge}
      <View style={styles.textCol}>
        <AppText variant="h2" weight="bold" color={colors.textPrimary}>
          LocalMind
        </AppText>
        {subtitle ? (
          <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  badgeContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  gradientBox: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  fullRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  textCol: {
    marginLeft: 12,
    justifyContent: 'center',
  },
});

