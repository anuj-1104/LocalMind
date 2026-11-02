/**
 * Premium UI kit — reusable high-polish building blocks shared across screens.
 * Spring press-feedback wrappers, an animated bottom ActionSheet, document
 * status chips, and file-type badges.
 */
import React from 'react';
import {Modal, Pressable, StyleSheet, View} from 'react-native';
import {Icon, type IconName} from './Icon';
import {AppText} from './AppText';
import {radius as rad, spacing} from '../theme/spacing';
import {useTheme} from '../theme/useTheme';

export { PressableScale, type PressableScaleProps } from './PressableScale';

/* ------------------------------------------------------------------ */
/* ActionSheet — animated bottom sheet with grouped action items       */
/* ------------------------------------------------------------------ */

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

interface ActionSheetProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  headerIcon?: {icon: IconName; color: string; bg: string};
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
  const colors = theme.colors;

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
          style={styles.backdrop}
          onPress={onClose}
          accessibilityLabel="Close menu"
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
          <View style={[styles.sheetHandleDot, {backgroundColor: colors.outlineVariant}]} />
          {title || headerIcon ? (
            <View style={styles.sheetHeadRow}>
              {headerIcon ? (
                <View style={[styles.sheetHeadIcon, {backgroundColor: headerIcon.bg}]}>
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
              style={({pressed}) => [
                styles.sheetItem,
                action.disabled && {opacity: 0.45},
                pressed && {backgroundColor: colors.surfaceVariant},
              ]}
              accessibilityRole="button"
              accessibilityLabel={action.label}>
              <View style={[styles.sheetItemIcon, {backgroundColor: action.iconBg}]}>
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
            style={({pressed}) => [
              styles.sheetCancel,
              {
                backgroundColor: colors.surfaceVariant,
                borderColor: colors.outlineVariant,
                borderWidth: 1,
              },
              pressed && {opacity: 0.7},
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

/* ------------------------------------------------------------------ */
/* StatusChip — document state dot + label                             */
/* ------------------------------------------------------------------ */

export type DocState = 'ready' | 'processing' | 'offline' | 'failed';

export const DOC_STATE_META: Record<DocState, {color: string; label: string}> = {
  ready: {color: '#10B981', label: 'Ready'},
  processing: {color: '#F59E0B', label: 'Processing'},
  offline: {color: '#8B5CF6', label: 'Saved offline'},
  failed: {color: '#EF4444', label: 'Failed'},
};

export const StatusChip: React.FC<{state: DocState; size?: number}> = ({state, size = 7}) => {
  const meta = DOC_STATE_META[state];
  return (
    <View style={styles.chipRow}>
      <View style={[styles.chipDot, {backgroundColor: meta.color, width: size, height: size, borderRadius: size / 2}]} />
      <AppText size={11} weight="bold" color={meta.color}>
        {meta.label}
      </AppText>
    </View>
  );
};

/** Maps a raw document status string to a normalized DocState. */
export function docStateFromStatus(status?: string, hasBackend?: boolean): DocState {
  const s = (status || '').toLowerCase();
  if (s === 'saved_offline') return 'offline';
  if (s === 'failed') return 'failed';
  if (['ready', 'analyzed', 'completed', 'indexed', 'uploaded'].includes(s)) return 'ready';
  if (['processing', 'uploading'].includes(s)) return 'processing';
  return hasBackend ? 'ready' : 'offline';
}

/* ------------------------------------------------------------------ */
/* FileTypeBadge — rounded tinted square with the file-type icon       */
/* ------------------------------------------------------------------ */

export const FileTypeBadge: React.FC<{
  icon: IconName;
  color: string;
  bg: string;
  size?: number;
}> = ({icon, color, bg, size = 44}) => (
  <View
    style={{
      width: size,
      height: size,
      borderRadius: size * 0.3,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: bg,
    }}>
    <Icon name={icon} size={size * 0.56} color={color} />
  </View>
);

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
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: spacing.lg,
    paddingTop: 10,
    paddingBottom: 26,
    zIndex: 10,
  },
  sheetHandleDot: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(120,120,132,0.35)',
    marginBottom: 12,
  },
  sheetHeadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingBottom: 12,
    marginBottom: 4,
  },
  sheetHeadIcon: {width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center'},
  sheetHeadText: {flex: 1},
  sheetItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 11,
    paddingHorizontal: 8,
    borderRadius: 14,
  },
  sheetItemIcon: {width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center'},
  sheetItemText: {flex: 1},
  sheetCancel: {
    marginTop: 8,
    paddingVertical: 13,
    borderRadius: rad.lg,
    backgroundColor: 'rgba(120,120,132,0.10)',
    alignItems: 'center',
  },
  chipRow: {flexDirection: 'row', alignItems: 'center', gap: 5},
  chipDot: {},
});
