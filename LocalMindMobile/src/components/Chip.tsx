/** Chip / SelectableChip, Avatar and Badge primitives. */
import React from 'react';
import {Pressable, StyleSheet, ViewStyle, StyleProp} from 'react-native';
import {AppText} from './AppText';
import {Icon, type IconName} from './Icon';
import {useTheme} from '../theme/useTheme';
import {radius, spacing} from '../theme/spacing';

/* ------------------------------------------------------------------ */
/* Chip                                                                */
/* ------------------------------------------------------------------ */

interface ChipProps {
  label: string;
  onPress?: () => void;
  selected?: boolean;
  icon?: IconName;
  closable?: boolean;
  onClose?: () => void;
  style?: StyleProp<ViewStyle>;
}

export const Chip: React.FC<ChipProps> = ({label, onPress, selected, icon, closable, onClose, style}) => {
  const theme = useTheme();
  const {colors} = theme;
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityState={selected ? {selected: true} : undefined}
      onPress={onPress}
      style={[
        styles.chip,
        {
          backgroundColor: selected ? colors.primary : colors.surfaceContainerHigh,
          borderColor: selected ? colors.primary : colors.outlineVariant,
        },
        style,
      ]}>
      {icon ? <Icon name={icon} size={16} color={selected ? colors.onPrimary : colors.primary} style={{marginRight: 4}} /> : null}
      <AppText weight="medium" size={13} color={selected ? colors.onPrimary : colors.textPrimary}>
        {label}
      </AppText>
      {closable ? (
        <Pressable onPress={onClose} hitSlop={8} style={styles.close} accessibilityLabel={`Remove ${label}`}>
          <Icon name="close" size={14} color={selected ? colors.onPrimary : colors.textTertiary} />
        </Pressable>
      ) : null}
    </Pressable>
  );
};

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: radius.full,
    borderWidth: 1,
    minHeight: 36,
  },
  close: {marginLeft: 4, padding: 2},
});
