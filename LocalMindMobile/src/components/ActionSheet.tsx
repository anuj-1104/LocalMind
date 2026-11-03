/**
 * ActionSheet — Production Animated Bottom Action Menu.
 * Follows Google Material 3 / iOS sheet guidelines with clean 48dp touch targets,
 * grouped action items, accessible labels, and theme awareness.
 */
import React from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { Icon, type IconName } from './Icon';
import { AppText } from './AppText';
import { radius as rad, spacing } from '../theme/spacing';
import { useTheme } from '../theme/useTheme';

export interface SheetAction {
  key: string;
  icon: IconName;
  iconColor: string;
  iconBg: string;
  label: string;
  description?: string;
  destructive?: boolean;
  disabled?: boolean;
  onPress: () => void;
}

export interface ActionSheetProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  headerIcon?: { icon: IconName; color: string; bg: string };
  actions: SheetAction[];
}

export const ActionSheet: React.FC<ActionSheetProps> = ({
  visible,
  onClose,
  title,
  subtitle,
  headerIcon,
  actions,
}) => {
  const theme = useTheme();
  const { colors } = theme;

  if (!visible) {
    return null;
  }

  return (
    <Modal
      transparent
      animationType="fade"
      onRequestClose={onClose}
      visible={visible}
      statusBarTranslucent>
      <View style={styles.sheetRoot}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close menu"
          style={styles.backdrop}
          onPress={onClose}
        />
        <View
          style={[
            styles.sheetPanel,
            {
              backgroundColor: colors.surfaceElevated,
              borderTopColor: colors.outlineVariant,
              borderTopWidth: 1,
            },
          ]}>
          <View style={[styles.sheetHandleDot, { backgroundColor: colors.outlineVariant }]} />
          {title || headerIcon ? (
            <View style={styles.sheetHeadRow}>
              {headerIcon ? (
                <View style={[styles.sheetHeadIcon, { backgroundColor: headerIcon.bg }]}>
                  <Icon name={headerIcon.icon} size={20} color={headerIcon.color} />
                </View>
              ) : null}
              <View style={styles.sheetHeadText}>
                {title ? (
                  <AppText weight="bold" size={15} color={colors.textPrimary} numberOfLines={1}>
                    {title}
                  </AppText>
                ) : null}
                {subtitle ? (
                  <AppText size={12} color={colors.textSecondary} numberOfLines={1}>
                    {subtitle}
                  </AppText>
                ) : null}
              </View>
              <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close">
                <Icon name="close" size={19} color={colors.textTertiary} />
              </Pressable>
            </View>
          ) : null}

          {actions.map(action => (
            <Pressable
              key={action.key}
              onPress={action.disabled ? undefined : action.onPress}
              disabled={action.disabled}
              style={({ pressed }) => [
                styles.sheetItem,
                action.disabled && { opacity: 0.45 },
                pressed && { backgroundColor: colors.surfaceVariant },
              ]}
              accessibilityRole="button"
              accessibilityLabel={action.label}>
              <View style={[styles.sheetItemIcon, { backgroundColor: action.iconBg }]}>
                <Icon name={action.icon} size={19} color={action.iconColor} />
              </View>
              <View style={styles.sheetItemText}>
                <AppText
                  weight="bold"
                  size={14}
                  color={action.destructive ? colors.error : colors.textPrimary}>
                  {action.label}
                </AppText>
                {action.description ? (
                  <AppText size={12} color={colors.textSecondary} numberOfLines={1}>
                    {action.description}
                  </AppText>
                ) : null}
              </View>
              <Icon name="chevron-right" size={17} color={colors.textTertiary} />
            </Pressable>
          ))}

          <Pressable
            style={({ pressed }) => [
              styles.sheetCancel,
              {
                backgroundColor: colors.surfaceVariant,
                borderColor: colors.outlineVariant,
                borderWidth: 1,
              },
              pressed && { opacity: 0.7 },
            ]}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Cancel">
            <AppText weight="bold" size={14} color={colors.textPrimary}>
              Cancel
            </AppText>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  sheetRoot: {
    flex: 1,
    justifyContent: 'flex-end',
    width: '100%',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
  },
  sheetPanel: {
    width: '100%',
    alignSelf: 'stretch',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: spacing.lg,
    paddingTop: 10,
    paddingBottom: 26,
    zIndex: 10,
  },
  sheetHandleDot: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: 2,
    marginBottom: 12,
  },
  sheetHeadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingBottom: 12,
    marginBottom: 4,
  },
  sheetHeadIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  sheetHeadText: { flex: 1 },
  sheetItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderRadius: rad.md,
  },
  sheetItemIcon: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  sheetItemText: { flex: 1 },
  sheetCancel: {
    marginTop: 10,
    paddingVertical: 13,
    borderRadius: rad.md,
    alignItems: 'center',
  },
});

