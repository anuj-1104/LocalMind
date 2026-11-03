/**
 * ConfirmDialog — Accessible Confirmation Modal.
 * Standardized replacement for platform alert dialogs with high contrast and explicit confirm/cancel actions.
 */
import React from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { AppText } from './AppText';
import { Button } from './Button';
import { useTheme } from '../theme/useTheme';
import { elevation, radius, spacing } from '../theme/spacing';

export interface ConfirmDialogProps {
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
      <Pressable accessibilityRole="button" accessibilityLabel="Dismiss dialog" style={styles.backdrop} onPress={onCancel}>
        <View
          style={[
            styles.dialog,
            {
              backgroundColor: theme.colors.surfaceElevated,
              borderColor: theme.colors.outlineVariant,
              borderWidth: 1,
              ...elevation(3, theme.colors.shadow),
            },
          ]}>
          <AppText variant="subtitle" style={styles.dialogTitle}>
            {title}
          </AppText>
          <AppText color={theme.colors.textSecondary} style={styles.dialogMessage}>
            {message}
          </AppText>
          <View style={styles.dialogActions}>
            <Button
              title={cancelLabel}
              onPress={onCancel}
              variant="text"
              fullWidth={false}
              style={{ marginRight: spacing.sm }}
            />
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

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  dialog: {
    width: '100%',
    maxWidth: 380,
    borderRadius: radius.lg,
    padding: spacing.xl,
  },
  dialogTitle: {
    marginBottom: spacing.xs,
  },
  dialogMessage: {
    marginBottom: spacing.lg,
    lineHeight: 20,
  },
  dialogActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    marginTop: spacing.xs,
  },
});

