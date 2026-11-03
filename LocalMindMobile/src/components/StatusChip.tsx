/**
 * StatusChip & FileTypeBadge — Document status chip and file type visual badges.
 */
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';

export type DocState = 'ready' | 'processing' | 'offline' | 'failed';

export const DOC_STATE_META: Record<DocState, { color: string; label: string }> = {
  ready: { color: '#10B981', label: 'Ready' },
  processing: { color: '#F59E0B', label: 'Processing' },
  offline: { color: '#8B5CF6', label: 'Saved offline' },
  failed: { color: '#EF4444', label: 'Failed' },
};

export const StatusChip: React.FC<{ state: DocState; size?: number }> = ({ state, size = 7 }) => {
  const meta = DOC_STATE_META[state];
  return (
    <View style={styles.chipRow}>
      <View style={[styles.chipDot, { backgroundColor: meta.color, width: size, height: size, borderRadius: size / 2 }]} />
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

export const FileTypeBadge: React.FC<{
  icon: IconName;
  color: string;
  bg: string;
  size?: number;
}> = ({ icon, color, bg, size = 44 }) => (
  <View
    style={{
      width: size,
      height: size,
      borderRadius: size * 0.28,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: bg,
    }}>
    <Icon name={icon} size={size * 0.56} color={color} />
  </View>
);

const styles = StyleSheet.create({
  chipRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  chipDot: {},
});

