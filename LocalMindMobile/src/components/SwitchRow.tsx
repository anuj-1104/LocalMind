/**
 * Modern Switch & Toggle Row Component.
 * Ideal for Settings, Preferences, and Mode selectors.
 */
import React from 'react';
import {
  Pressable,
  StyleProp,
  StyleSheet,
  Switch,
  View,
  ViewStyle,
} from 'react-native';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';
import { useTheme } from '../theme/useTheme';
import { spacing, radius } from '../theme/spacing';
import { hapticFeedback } from '../services/hapticService';

export interface SwitchRowProps {
  label: string;
  description?: string;
  value: boolean;
  onValueChange: (val: boolean) => void;
  icon?: IconName;
  iconColor?: string;
  iconBg?: string;
  disabled?: boolean;
  bordered?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export const SwitchRow: React.FC<SwitchRowProps> = ({
  label,
  description,
  value,
  onValueChange,
  icon,
  iconColor,
  iconBg,
  disabled = false,
  bordered = false,
  style,
  testID,
}) => {
  const theme = useTheme();

  const handleToggle = () => {
    if (disabled) return;
    hapticFeedback.lightTick();
    onValueChange(!value);
  };

  return (
    <Pressable
      testID={testID}
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled }}
      accessibilityLabel={label}
      onPress={handleToggle}
      disabled={disabled}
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
        {icon ? (
          <View
            style={[
              styles.iconWrapper,
              {
                backgroundColor:
                  iconBg ?? (value ? theme.colors.primaryContainer : theme.colors.surfaceVariant),
              },
            ]}>
            <Icon
              name={icon}
              size={20}
              color={iconColor ?? (value ? theme.colors.primary : theme.colors.textSecondary)}
            />
          </View>
        ) : null}

        <View style={styles.textContainer}>
          <AppText
            variant="body"
            weight="medium"
            color={disabled ? theme.colors.textDisabled : theme.colors.textPrimary}>
            {label}
          </AppText>
          {description ? (
            <AppText
              variant="caption"
              color={theme.colors.textSecondary}
              style={styles.description}>
              {description}
            </AppText>
          ) : null}
        </View>
      </View>

      <Switch
        value={value}
        onValueChange={handleToggle}
        disabled={disabled}
        trackColor={{
          false: theme.dark ? '#333340' : '#E2E8F0',
          true: theme.colors.primary,
        }}
        thumbColor={theme.colors.onPrimary}
      />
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
    marginRight: spacing.md,
  },
  iconWrapper: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  textContainer: {
    flex: 1,
    justifyContent: 'center',
  },
  description: {
    marginTop: 2,
  },
});

