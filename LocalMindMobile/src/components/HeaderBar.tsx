/**
 * Standardized Modern Header / AppBar Component.
 * Features 48dp accessible touch targets, subtitle support, status badges,
 * and customizable right action icons.
 */
import React from 'react';
import {
  Pressable,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';
import { useTheme } from '../theme/useTheme';
import { spacing } from '../theme/spacing';

export interface HeaderAction {
  icon: IconName;
  onPress: () => void;
  accessibilityLabel: string;
  color?: string;
  badge?: number | string;
}

export interface HeaderBarProps {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  showBack?: boolean;
  backIcon?: IconName;
  rightActions?: HeaderAction[];
  rightElement?: React.ReactNode;
  statusBadge?: {
    text: string;
    variant?: 'success' | 'warning' | 'info' | 'neutral';
  };
  style?: StyleProp<ViewStyle>;
  transparent?: boolean;
  bordered?: boolean;
}

export const HeaderBar: React.FC<HeaderBarProps> = ({
  title,
  subtitle,
  onBack,
  showBack = true,
  backIcon = 'arrow-left',
  rightActions,
  rightElement,
  statusBadge,
  style,
  transparent = false,
  bordered = true,
}) => {
  const theme = useTheme();
  const navigation = useNavigation();

  const handleBack = () => {
    if (onBack) {
      onBack();
    } else if (navigation.canGoBack()) {
      navigation.goBack();
    }
  };

  const badgeColors = {
    success: { bg: theme.colors.successContainer, text: theme.colors.success },
    warning: { bg: theme.colors.warningContainer, text: theme.colors.warning },
    info: { bg: theme.colors.primaryContainer, text: theme.colors.primary },
    neutral: { bg: theme.colors.surfaceVariant, text: theme.colors.textSecondary },
  }[statusBadge?.variant ?? 'neutral'];

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: transparent ? 'transparent' : theme.colors.surface,
          borderBottomColor: bordered ? theme.colors.outlineVariant : 'transparent',
          borderBottomWidth: bordered ? 1 : 0,
        },
        style,
      ]}>
      <View style={styles.leftContainer}>
        {showBack ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={handleBack}
            hitSlop={8}
            style={({ pressed }) => [
              styles.backButton,
              pressed && { backgroundColor: theme.colors.surfaceVariant },
            ]}>
            <Icon name={backIcon} size={22} color={theme.colors.textPrimary} />
          </Pressable>
        ) : null}

        <View style={styles.titleContainer}>
          <View style={styles.titleRow}>
            <AppText
              variant="h3"
              weight="bold"
              numberOfLines={1}
              color={theme.colors.textPrimary}
              style={styles.titleText}>
              {title}
            </AppText>
            {statusBadge ? (
              <View style={[styles.badge, { backgroundColor: badgeColors.bg }]}>
                <AppText size={11} weight="semibold" color={badgeColors.text}>
                  {statusBadge.text}
                </AppText>
              </View>
            ) : null}
          </View>
          {subtitle ? (
            <AppText
              size={12}
              weight="medium"
              numberOfLines={1}
              color={theme.colors.textSecondary}
              style={styles.subtitleText}>
              {subtitle}
            </AppText>
          ) : null}
        </View>
      </View>

      <View style={styles.rightContainer}>
        {rightElement}
        {rightActions?.map((action, idx) => (
          <Pressable
            key={`action-${idx}`}
            accessibilityRole="button"
            accessibilityLabel={action.accessibilityLabel}
            onPress={action.onPress}
            hitSlop={8}
            style={({ pressed }) => [
              styles.actionButton,
              pressed && { backgroundColor: theme.colors.surfaceVariant },
            ]}>
            <Icon
              name={action.icon}
              size={22}
              color={action.color ?? theme.colors.textPrimary}
            />
            {action.badge !== undefined ? (
              <View style={[styles.actionBadge, { backgroundColor: theme.colors.primary }]}>
                <AppText size={9} weight="bold" color={theme.colors.onPrimary}>
                  {action.badge}
                </AppText>
              </View>
            ) : null}
          </Pressable>
        ))}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.sm,
    width: '100%',
  },
  leftContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  backButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 4,
  },
  titleContainer: {
    flex: 1,
    justifyContent: 'center',
    marginLeft: 4,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  titleText: {
    marginRight: 8,
  },
  subtitleText: {
    marginTop: 1,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 12,
  },
  rightContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  actionButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 2,
    position: 'relative',
  },
  actionBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
});
