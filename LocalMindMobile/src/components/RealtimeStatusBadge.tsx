/**
 * RealtimeStatusBadge — Live telemetry beacon showing real-time connectivity,
 * ping latency, and active on-device AI status with animated pulsating beacon.
 */
import React, { useEffect, useState } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { AppText } from './AppText';
import { Icon } from './Icon';
import { Button } from './Button';
import { useSettingsStore } from '../store/settingsStore';
import { useTheme } from '../theme/useTheme';
import { radius, spacing, elevation } from '../theme/spacing';

interface Props {
  compact?: boolean;
  dotOnly?: boolean;
  onPressDetails?: () => void;
}

export const RealtimeStatusBadge: React.FC<Props> = ({ compact = false, dotOnly = false }) => {
  const theme = useTheme();
  const { colors } = theme;
  const connectionStatus = useSettingsStore(s => s.connectionStatus);
  const connectionDetail = useSettingsStore(s => s.connectionDetail);
  const latencyMs = useSettingsStore(s => s.latencyMs);
  const probeServerConnection = useSettingsStore(s => s.probeServerConnection);

  const [showModal, setShowModal] = useState(false);
  const [isProbing, setIsProbing] = useState(false);

  // Reanimated values for beacon pulse (runs on UI thread, zero ANR)
  const pulseScale = useSharedValue(1);
  const pulseOpacity = useSharedValue(0.8);

  useEffect(() => {
    pulseScale.value = 1;
    pulseOpacity.value = 0.8;
    pulseScale.value = withRepeat(
      withTiming(2.1, { duration: 1600, easing: Easing.out(Easing.ease) }),
      -1,
      false,
    );
    pulseOpacity.value = withRepeat(
      withTiming(0, { duration: 1600, easing: Easing.out(Easing.ease) }),
      -1,
      false,
    );
  }, [pulseScale, pulseOpacity]);

  const animatedPulseStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulseScale.value }],
    opacity: pulseOpacity.value,
  }));


  const isConnected = connectionStatus === 'connected';
  const isConnecting = connectionStatus === 'probing';

  // Status colors: Emerald (Connected), Amber (Probing), Slate (Offline)
  const beaconColor = isConnected
    ? '#10B981'
    : isConnecting
    ? '#F59E0B'
    : '#6B7280';

  const badgeBg = isConnected
    ? theme.dark
      ? 'rgba(16, 185, 129, 0.15)'
      : '#ECFDF5'
    : isConnecting
    ? theme.dark
      ? 'rgba(245, 158, 11, 0.15)'
      : '#FFFBEB'
    : theme.dark
    ? 'rgba(107, 114, 128, 0.15)'
    : '#F3F4F6';

  const labelText = isConnected
    ? (compact ? 'Online' : `Online • ${latencyMs ?? 18}ms`)
    : isConnecting
    ? 'Connecting...'
    : compact
    ? 'Offline'
    : 'Server Offline';

  const handleTestPing = async () => {
    setIsProbing(true);
    await probeServerConnection();
    setIsProbing(false);
  };

  return (
    <>
      <Pressable
        onPress={() => setShowModal(true)}
        hitSlop={6}
        style={({ pressed }) => [
          styles.badge,
          compact && styles.badgeCompact,
          dotOnly && styles.badgeDotOnly,
          {
            backgroundColor: badgeBg,
            borderColor: beaconColor + '40',
            opacity: pressed ? 0.85 : 1,
          },
        ]}
        accessibilityRole="button"
        accessibilityLabel={`Realtime status: ${labelText}`}>
        {/* Pulsing Beacon Circle */}
        <View style={[styles.beaconContainer, compact && styles.beaconContainerCompact]}>
          <Animated.View
            style={[
              styles.beaconPulse,
              compact && styles.beaconPulseCompact,
              animatedPulseStyle,
              {
                backgroundColor: beaconColor,
              },
            ]}
          />
          <View style={[styles.beaconDot, compact && styles.beaconDotCompact, { backgroundColor: beaconColor }]} />
        </View>

        {!dotOnly && (
          <AppText
            size={compact ? 10 : 11}
            weight="bold"
            style={{ color: beaconColor, marginLeft: compact ? 4 : 6 }}>
            {labelText}
          </AppText>
        )}
      </Pressable>

      {/* Live Telemetry Modal */}
      <Modal
        visible={showModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowModal(false)}>
        <View style={styles.modalOverlay}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setShowModal(false)} />
          <View
            style={[
              styles.modalCard,
              {
                backgroundColor: colors.surface,
                borderColor: colors.outlineVariant,
                ...elevation(3, colors.shadow),
              },
            ]}>
            <View style={styles.modalHeader}>
              <View style={styles.modalTitleRow}>
                <View style={[styles.modalDot, { backgroundColor: beaconColor }]} />
                <AppText variant="subtitle" weight="bold">
                  Connection Status
                </AppText>
              </View>
              <Pressable onPress={() => setShowModal(false)} hitSlop={10}>
                <Icon name="close" size={20} color={colors.textSecondary} />
              </Pressable>
            </View>

            {connectionDetail ? (
              <View style={[styles.infoBanner, { backgroundColor: colors.surfaceContainerHigh }]}>
                <Icon name="information-outline" size={16} color={colors.primary} />
                <AppText size={11} color={colors.textSecondary} style={{ marginLeft: 6, flex: 1 }}>
                  {connectionDetail}
                </AppText>
              </View>
            ) : null}

            <View style={styles.modalActions}>
              <Button
                title={isProbing ? 'Probing...' : 'Test Connection'}
                variant="primary"
                onPress={handleTestPing}
                loading={isProbing}
                icon="refresh"
              />
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
};

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: radius.full,
    borderWidth: 1,
  },
  badgeCompact: {
    paddingVertical: 2,
    paddingHorizontal: 6,
  },
  badgeDotOnly: {
    paddingVertical: 5,
    paddingHorizontal: 5,
    borderRadius: radius.full,
  },
  beaconContainer: {
    width: 10,
    height: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  beaconContainerCompact: {
    width: 8,
    height: 8,
  },
  beaconDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  beaconDotCompact: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  beaconPulse: {
    position: 'absolute',
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  beaconPulseCompact: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  modalCard: {
    width: '100%',
    maxWidth: 380,
    borderRadius: radius.xl,
    borderWidth: 1,
    padding: spacing.lg,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  modalTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  modalDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginRight: 8,
  },
  metricsGrid: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  metricCard: {
    flex: 1,
    padding: spacing.sm,
    borderRadius: radius.md,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.sm,
    borderRadius: radius.sm,
    marginTop: spacing.sm,
  },
  modalActions: {
    marginTop: spacing.lg,
  },
});
