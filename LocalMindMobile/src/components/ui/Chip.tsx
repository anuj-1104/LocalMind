/**
 * LocalMind AI — Modern Selectable Chip UI Primitive.
 * Features:
 * - Tactile spring touch scaling via PressableScale
 * - Selected active glow & high-contrast indicator
 * - Icon and closable button support
 * - Backwards-compatible with existing ChipProps
 */
import React from 'react';
import { Pressable, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { PressableScale } from './PressableScale';
import { AppText } from '../AppText';
import { Icon, type IconName } from '../Icon';
import { useTheme } from '../../theme/useTheme';
import { radius, spacing } from '../../theme/spacing';

export interface ChipProps {
  label: string;
  onPress?: () => void;
  selected?: boolean;
  icon?: IconName;
  closable?: boolean;
  onClose?: () => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export const Chip: React.FC<ChipProps> = ({
  label,
  onPress,
  selected,
  icon,
  closable,
  onClose,
  style,
  testID,
}) => {
  const theme = useTheme();
  const { colors, dark } = theme;

  const bg = selected
    ? dark
      ? '#6366F1'
      : '#4F46E5'
    : dark
    ? '#161926'
    : '#F1F5F9';

  const borderColor = selected
    ? dark
      ? '#818CF8'
      : '#4F46E5'
    : dark
    ? 'rgba(255, 255, 255, 0.08)'
    : 'rgba(15, 23, 42, 0.08)';

  const textColor = selected
    ? '#FFFFFF'
    : colors.textPrimary;

  const iconColor = selected
    ? '#FFFFFF'
    : dark
    ? '#A5B4FC'
    : colors.primary;

  const content = (
    <View style={styles.contentRow}>
      {icon ? (
        <Icon
          name={icon}
          size={15}
          color={iconColor}
          style={styles.icon}
        />
      ) : null}

      <AppText
        weight={selected ? 'semibold' : 'medium'}
        size={13}
        color={textColor}
        style={styles.text}>
        {label}
      </AppText>

      {closable ? (
        <Pressable
          onPress={onClose}
          hitSlop={8}
          accessibilityLabel={`Remove ${label}`}
          style={styles.closeBtn}>
          <Icon
            name="close"
            size={13}
            color={selected ? '#FFFFFF' : colors.textTertiary}
          />
        </Pressable>
      ) : null}
    </View>
  );

  const chipContainerStyle: ViewStyle = {
    backgroundColor: bg,
    borderColor,
    borderWidth: 1,
    borderRadius: radius.full,
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    minHeight: 36,
    alignSelf: 'flex-start',
    alignItems: 'center',
    justifyContent: 'center',
  };

  if (onPress) {
    return (
      <PressableScale
        testID={testID}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityState={selected ? { selected: true } : undefined}
        accessibilityLabel={label}
        pressScale={0.96}
        style={[chipContainerStyle, style]}>
        {content}
      </PressableScale>
    );
  }

  return (
    <View testID={testID} style={[chipContainerStyle, style]}>
      {content}
    </View>
  );
};

const styles = StyleSheet.create({
  contentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: {
    marginRight: 6,
  },
  text: {
    includeFontPadding: false,
  },
  closeBtn: {
    marginLeft: 6,
    padding: 2,
  },
});

