/**
 * Modern, Accessible List Item Primitive.
 * Features customizable left/right accessories, subtitles, badges,
 * tactile press feedback, and 48dp minimum touch target.
 */
import React from 'react';
import {
  Pressable,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';
import { useTheme } from '../theme/useTheme';
import { spacing, radius } from '../theme/spacing';
import { hapticFeedback } from '../services/hapticService';

export interface ListItemProps {
  title: string;
  subtitle?: string;
  leftIcon?: IconName;
  leftIconColor?: string;
  leftIconBg?: string;
  leftElement?: React.ReactNode;
  rightElement?: React.ReactNode;
  rightValue?: string;
  showChevron?: boolean;
  onPress?: () => void;
  disabled?: boolean;
  destructive?: boolean;
  bordered?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export const ListItem: React.FC<ListItemProps> = ({
  title,
  subtitle,
  leftIcon,
  leftIconColor,
  leftIconBg,
  leftElement,
  rightElement,
  rightValue,
  showChevron = false,
  onPress,
  disabled = false,
  destructive = false,
  bordered = false,
  style,
  testID,
}) => {
  const theme = useTheme();

  const handlePress = () => {
    if (disabled || !onPress) return;
    hapticFeedback.lightTick();
    onPress();
  };

  const titleColor = destructive
    ? theme.colors.error
    : disabled
    ? theme.colors.textDisabled
    : theme.colors.textPrimary;

  const iconColor = destructive
    ? theme.colors.error
    : leftIconColor ?? theme.colors.primary;

  const iconBackground = leftIconBg ?? (destructive ? theme.colors.errorContainer : theme.colors.primaryContainer);

  return (
    <Pressable
      testID={testID}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityState={{ disabled }}
      disabled={disabled || !onPress}
      onPress={handlePress}
      style={({ pressed }) => [
        styles.container,
        bordered && {
          borderBottomWidth: 1,
          borderBottomColor: theme.colors.outlineVariant,
        },
        pressed && !disabled && { backgroundColor: theme.colors.surfaceVariant },
        disabled && styles.disabled,
        style,
      ]}>
      <View style={styles.left}>
        {leftElement ? (
          leftElement
        ) : leftIcon ? (
          <View style={[styles.iconWrapper, { backgroundColor: iconBackground }]}>
            <Icon name={leftIcon} size={20} color={iconColor} />
          </View>
        ) : null}

        <View style={styles.textContainer}>
          <AppText
            variant="body"
            weight="semibold"
            color={titleColor}
            numberOfLines={1}>
            {title}
          </AppText>
          {subtitle ? (
            <AppText
              variant="caption"
              color={theme.colors.textSecondary}
              numberOfLines={2}
              style={styles.subtitle}>
              {subtitle}
            </AppText>
          ) : null}
        </View>
      </View>

      <View style={styles.right}>
        {rightValue ? (
          <AppText
            variant="bodySmall"
            color={theme.colors.textSecondary}
            style={styles.rightValue}>
            {rightValue}
          </AppText>
        ) : null}
        {rightElement}
        {showChevron ? (
          <Icon
            name="chevron-right"
            size={20}
            color={theme.colors.textTertiary}
            style={styles.chevron}
          />
        ) : null}
      </View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  container: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  disabled: {
    opacity: 0.5,
  },
  left: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: spacing.sm,
  },
  iconWrapper: {
    width: 38,
    height: 38,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  textContainer: {
    flex: 1,
    justifyContent: 'center',
  },
  subtitle: {
    marginTop: 2,
  },
  right: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  rightValue: {
    marginRight: spacing.xs,
  },
  chevron: {
    marginLeft: spacing.xs,
  },
});

