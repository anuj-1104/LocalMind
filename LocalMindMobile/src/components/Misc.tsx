/** Badge + Confirm dialog (replaces MaterialAlertDialog) + SearchBar. */
import React from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import {AppText} from './AppText';
import {Button} from './Button';
import {Icon} from './Icon';
import {useTheme} from '../theme/useTheme';
import {elevation, radius, spacing} from '../theme/spacing';

/* ------------------------------------------------------------------ */
/* Badge                                                               */
/* ------------------------------------------------------------------ */

export const Badge: React.FC<{label: string; tone?: 'success' | 'warning' | 'error' | 'info'}> = ({
  label,
  tone = 'info',
}) => {
  const theme = useTheme();
  const tones = {
    success: theme.colors.successContainer,
    warning: theme.colors.warningContainer,
    error: theme.colors.errorContainer,
    info: theme.colors.primaryContainer,
  };
  return (
    <View style={[styles.badge, {backgroundColor: tones[tone]}]}>
      <AppText size={11} weight="bold">
        {label}
      </AppText>
    </View>
  );
};

/* ------------------------------------------------------------------ */
/* ConfirmDialog                                                       */
/* ------------------------------------------------------------------ */

interface ConfirmDialogProps {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  visible,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive,
  loading,
  onConfirm,
  onCancel,
}) => {
  const theme = useTheme();
  return (
    <Modal transparent visible={visible} animationType="fade" onRequestClose={onCancel}>
      <Pressable style={styles.backdrop} onPress={onCancel}>
        <View
          style={[
            styles.dialog,
            {backgroundColor: theme.colors.surface, ...elevation(3, theme.colors.shadow)},
          ]}>
          <AppText variant="subtitle" style={styles.dialogTitle}>
            {title}
          </AppText>
          <AppText color={theme.colors.textSecondary} style={styles.dialogMessage}>
            {message}
          </AppText>
          <View style={styles.dialogActions}>
            <Button title={cancelLabel} onPress={onCancel} variant="text" fullWidth={false} style={{marginRight: spacing.sm}} />
            <Button
              title={confirmLabel}
              onPress={onConfirm}
              variant={destructive ? 'danger' : 'primary'}
              fullWidth={false}
              loading={loading}
            />
          </View>
        </View>
      </Pressable>
    </Modal>
  );
};

/* ------------------------------------------------------------------ */
/* SearchBar                                                           */
/* ------------------------------------------------------------------ */

interface SearchBarProps {
  value: string;
  onChangeText: (t: string) => void;
  placeholder?: string;
  onSearch?: () => void;
}

export const SearchBar: React.FC<SearchBarProps> = ({value, onChangeText, placeholder, onSearch}) => {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.search,
        {
          backgroundColor: theme.dark ? '#181C28' : theme.colors.surfaceContainerHigh,
          borderColor: theme.dark ? '#293144' : theme.colors.border,
          borderWidth: 1,
        },
      ]}>
      <Icon name="magnify" size={20} color={theme.dark ? '#A3B1C6' : theme.colors.textSecondary} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder ?? 'Search...'}
        placeholderTextColor={theme.colors.textTertiary}
        returnKeyType="search"
        onSubmitEditing={onSearch}
        style={[styles.searchInput, {color: theme.colors.textPrimary}]}
        accessibilityLabel={placeholder ?? 'Search'}
      />
      {value ? (
        <Pressable onPress={() => onChangeText('')} hitSlop={8} accessibilityLabel="Clear search">
          <Icon name="close-circle" size={18} color={theme.colors.textTertiary} />
        </Pressable>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.full,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing['2xl'],
  },
  dialog: {
    width: '100%',
    maxWidth: 420,
    borderRadius: radius.lg,
    padding: spacing['2xl'],
  },
  dialogTitle: {marginBottom: spacing.sm},
  dialogMessage: {marginBottom: spacing.xl},
  dialogActions: {flexDirection: 'row', justifyContent: 'flex-end', marginTop: spacing.sm},
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.full,
    paddingHorizontal: spacing.md,
    minHeight: 44,
  },
  searchInput: {flex: 1, marginLeft: spacing.sm, fontSize: 15},
});
