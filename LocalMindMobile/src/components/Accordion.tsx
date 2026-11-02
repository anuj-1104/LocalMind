/**
 * Accordion — Animated collapsible section with rotating chevron and haptic feedback.
 * Uses react-native-reanimated for 60fps UI-thread animation.
 */
import React, { useState } from 'react';
import {
  Pressable,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  interpolate,
} from 'react-native-reanimated';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';
import { useTheme } from '../theme/useTheme';
import { radius, spacing } from '../theme/spacing';
import { hapticFeedback } from '../services/hapticService';

interface AccordionProps {
  title: string;
  subtitle?: string;
  icon?: IconName;
  badge?: string | number;
  badgeColor?: string;
  defaultOpen?: boolean;
  onToggle?: (isOpen: boolean) => void;
  style?: StyleProp<ViewStyle>;
  headerStyle?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}

export const Accordion: React.FC<AccordionProps> = ({
  title,
  subtitle,
  icon,
  badge,
  badgeColor,
  defaultOpen = false,
  onToggle,
  style,
  headerStyle,
  contentStyle,
  children,
}) => {
  const theme = useTheme();
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const progress = useSharedValue(defaultOpen ? 1 : 0);

  const toggle = () => {
    hapticFeedback.lightTick();
    const next = !isOpen;
    setIsOpen(next);
    progress.value = withTiming(next ? 1 : 0, { duration: 250 });
    onToggle?.(next);
  };

  const chevronStyle = useAnimatedStyle(() => {
    const rotate = interpolate(progress.value, [0, 1], [0, 180]);
    return {
      transform: [{ rotate: `${rotate}deg` }],
    };
  });

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: theme.colors.surface,
          borderColor: isOpen ? theme.colors.primary : theme.colors.border,
        },
        style,
      ]}>
      <Pressable
        onPress={toggle}
        accessibilityRole="button"
        accessibilityState={{ expanded: isOpen }}
        accessibilityLabel={`${title}, accordion section`}
        style={[
          styles.header,
          isOpen && { borderBottomWidth: 1, borderBottomColor: theme.colors.divider },
          headerStyle,
        ]}>
        <View style={styles.headerLeft}>
          {icon ? (
            <View
              style={[
                styles.iconBox,
                {
                  backgroundColor: isOpen
                    ? `${theme.colors.primary}1A`
                    : theme.colors.surfaceContainerHigh,
                },
              ]}>
              <Icon
                name={icon}
                size={18}
                color={isOpen ? theme.colors.primary : theme.colors.textSecondary}
              />
            </View>
          ) : null}
          <View style={styles.titleWrap}>
            <View style={styles.titleRow}>
              <AppText
                weight="bold"
                size={14}
                color={isOpen ? theme.colors.textPrimary : theme.colors.textSecondary}>
                {title}
              </AppText>
              {badge !== undefined ? (
                <View
                  style={[
                    styles.badge,
                    {
                      backgroundColor:
                        badgeColor || (isOpen ? `${theme.colors.primary}22` : theme.colors.surfaceContainerHigh),
                    },
                  ]}>
                  <AppText
                    size={10}
                    weight="bold"
                    color={isOpen ? theme.colors.primary : theme.colors.textSecondary}>
                    {badge}
                  </AppText>
                </View>
              ) : null}
            </View>
            {subtitle ? (
              <AppText size={11} color={theme.colors.textTertiary} numberOfLines={1}>
                {subtitle}
              </AppText>
            ) : null}
          </View>
        </View>
        <Animated.View style={chevronStyle}>
          <Icon name="chevron-down" size={20} color={theme.colors.textSecondary} />
        </Animated.View>
      </Pressable>

      {isOpen ? <View style={[styles.content, contentStyle]}>{children}</View> : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    borderRadius: radius.md,
    borderWidth: 1,
    overflow: 'hidden',
    marginVertical: spacing.xs,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: spacing.sm,
  },
  iconBox: {
    width: 32,
    height: 32,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleWrap: {
    flex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  badge: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: radius.full,
  },
  content: {
    padding: spacing.md,
  },
});
