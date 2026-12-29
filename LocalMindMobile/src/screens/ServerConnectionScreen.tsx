/**
 * Server Connection Screen — Configure host URL for LocalMind AI.
 * Supports:
 * - Direct IP / port entry
 * - 1-tap presets (Android Emulator 10.0.2.2:8000, Localhost, Custom)
 * - Automatic local Wi-Fi / subnet probe & discovery
 * - Ping latency testing with instant health check
 * - Works both in Auth flow (pre-login) and Main flow (Settings)
 */
import React, { useEffect, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Screen } from '../components/Screen';
import { AppText } from '../components/AppText';
import { Button } from '../components/Button';
import { FormField } from '../components/FormField';
import { Icon } from '../components/Icon';
import { HeaderBar } from '../components/HeaderBar';
import { ErrorBoundary } from '../components/ui/ErrorBoundary';
import { Chip } from '../components/ui/Chip';
import { PressableScale } from '../components/PressableScale';
import { useTheme } from '../theme/useTheme';
import { radius, spacing, elevation } from '../theme/spacing';
import { useSettingsStore } from '../store/settingsStore';
import { HealthApi } from '../api';
import { validateServerUrl } from '../utils/validators';
import { hapticFeedback } from '../services/hapticService';
import { DEFAULT_SERVER_URL } from '../config/env';

const PRESETS = [
  { label: 'Host Wi-Fi', url: DEFAULT_SERVER_URL },
  { label: 'USB Reverse', url: 'http://127.0.0.1:8000/' },
  { label: 'Emulator', url: 'http://10.0.2.2:8000/' },
];

export const ServerConnectionScreen: React.FC = () => (
  <ErrorBoundary name="ServerConnectionScreen">
    <ServerConnectionScreenInner />
  </ErrorBoundary>
);

const ServerConnectionScreenInner: React.FC = () => {
  const theme = useTheme();
  const navigation = useNavigation();
  const isDark = theme.dark;

  const currentServerUrl = useSettingsStore(s => s.serverUrl);
  const connectionStatus = useSettingsStore(s => s.connectionStatus);
  const connectionDetail = useSettingsStore(s => s.connectionDetail);
  const setServerUrl = useSettingsStore(s => s.setServerUrl);
  const setConnectionStatus = useSettingsStore(s => s.setConnectionStatus);
  const useNewDesign = useSettingsStore(s => s.useNewDesign);

  const [url, setUrl] = useState(currentServerUrl);
  const [error, setError] = useState<string | null>(null);
  const [probing, setProbing] = useState(false);
  const [discovering, setDiscovering] = useState(false);

  useEffect(() => {
    if (currentServerUrl) {
      setUrl(currentServerUrl);
    }
  }, [currentServerUrl]);

  const handleBack = () => {
    hapticFeedback.lightTick();
    if (navigation.canGoBack()) {
      navigation.goBack();
    }
  };

  const autoDetect = async () => {
    hapticFeedback.mediumClick();
    setDiscovering(true);
    setConnectionStatus('probing', 'Scanning local network for LocalMind host...');
    try {
      const discovered = await useSettingsStore.getState().autoDiscoverServer();
      if (discovered) {
        setUrl(useSettingsStore.getState().serverUrl);
      }
    } finally {
      setDiscovering(false);
    }
  };

  const test = async () => {
    hapticFeedback.mediumClick();
    const err = validateServerUrl(url);
    if (err) {
      setError(err);
      return;
    }
    setError(null);
    setProbing(true);
    setConnectionStatus('probing');
    try {
      const { latencyMs } = await HealthApi.probe(url);
      setConnectionStatus('connected', `Connected (${latencyMs}ms latency)`);
      await setServerUrl(url);
    } catch (e) {
      setConnectionStatus('offline', e instanceof Error ? e.message : 'Server Offline');
    } finally {
      setProbing(false);
    }
  };

  const save = async () => {
    const err = validateServerUrl(url);
    if (err) {
      setError(err);
      return;
    }
    setError(null);
    await setServerUrl(url);
    handleBack();
  };

  const isConnected = connectionStatus === 'connected';
  const isOffline = connectionStatus === 'offline';
  const isProbing = connectionStatus === 'probing' || probing;

  const statusBg = isConnected
    ? isDark ? 'rgba(16, 185, 129, 0.12)' : '#ECFDF5'
    : isOffline
      ? isDark ? 'rgba(239, 68, 68, 0.12)' : '#FEF2F2'
      : isDark ? 'rgba(59, 130, 246, 0.12)' : '#EFF6FF';

  const statusBorder = isConnected
    ? isDark ? 'rgba(16, 185, 129, 0.35)' : '#A7F3D0'
    : isOffline
      ? isDark ? 'rgba(239, 68, 68, 0.35)' : '#FECACA'
      : isDark ? 'rgba(59, 130, 246, 0.35)' : '#BFDBFE';

  const statusColor = isConnected
    ? '#10B981'
    : isOffline
      ? '#EF4444'
      : '#3B82F6';

  return (
    <Screen keyboardAvoiding style={styles.container}>
      <HeaderBar
        title="Server Settings"
        subtitle="Local AI Host & Network Setup"
        onBack={handleBack}
        statusBadge={{
          text: isConnected ? 'Online' : isOffline ? 'Offline' : 'Probing',
          variant: isConnected ? 'success' : isOffline ? 'warning' : 'info',
        }}
      />

      <ScrollView contentContainerStyle={styles.contentScroll} showsVerticalScrollIndicator={false}>
        {/* ── Hero Info Card ── */}
        <View
          style={[
            styles.card,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.outlineVariant,
              ...elevation(1, theme.colors.shadow),
            },
          ]}>
          <View style={styles.cardHeaderRow}>
            <View style={[styles.iconBox, { backgroundColor: theme.colors.primaryContainer }]}>
              <Icon name="server-network" size={24} color={theme.colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <AppText weight="bold" size={15} color={theme.colors.textPrimary}>
                Host Configuration
              </AppText>
              <AppText size={12} color={theme.colors.textSecondary}>
                Connect to your LocalMind backend for air-gapped sovereign AI.
              </AppText>
            </View>
          </View>

          {/* Form Field */}
          <View style={styles.inputContainer}>
            <FormField
              label="Server URL"
              value={url}
              onChangeText={t => {
                setUrl(t);
                setError(null);
              }}
              placeholder="http://10.0.2.2:8000/"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              error={error ?? undefined}
              leftIcon="link-variant"
            />
          </View>

          {/* Presets */}
          <View style={styles.presetsBlock}>
            <AppText size={11} weight="semibold" color={theme.colors.textSecondary} style={{ marginBottom: 8 }}>
              QUICK PRESETS
            </AppText>
            <View style={styles.presetsRow}>
              {PRESETS.map(p => {
                const isActive = url === p.url;
                if (useNewDesign) {
                  return (
                    <Chip
                      key={p.label}
                      label={p.label}
                      selected={isActive}
                      onPress={() => {
                        setUrl(p.url);
                        setError(null);
                      }}
                      style={{ marginHorizontal: 3 }}
                    />
                  );
                }
                return (
                  <PressableScale
                    key={p.label}
                    pressScale={0.96}
                    onPress={() => {
                      hapticFeedback.lightTick();
                      setUrl(p.url);
                      setError(null);
                    }}
                    style={[
                      styles.presetChip,
                      {
                        backgroundColor: isActive
                          ? theme.dark ? 'rgba(133, 133, 255, 0.16)' : theme.colors.primaryContainer
                          : theme.colors.surfaceVariant,
                        borderColor: isActive ? theme.colors.primary : theme.colors.outlineVariant,
                      },
                    ]}>
                    <AppText
                      size={11.5}
                      weight={isActive ? 'bold' : 'medium'}
                      color={isActive ? theme.colors.primary : theme.colors.textSecondary}>
                      {p.label}
                    </AppText>
                  </PressableScale>
                );
              })}
            </View>
          </View>
        </View>

        {/* ── Live Connection Status Card ── */}
        <View
          style={[
            styles.statusCard,
            {
              backgroundColor: statusBg,
              borderColor: statusBorder,
            },
          ]}>
          <View style={styles.statusCardHeader}>
            <View style={[styles.statusIconWrap, { backgroundColor: `${statusColor}22` }]}>
              <Icon
                name={
                  isConnected
                    ? 'check-circle'
                    : isOffline
                      ? 'alert-circle'
                      : 'sync'
                }
                size={18}
                color={statusColor}
              />
            </View>
            <View style={{ flex: 1 }}>
              <AppText weight="bold" size={13} color={statusColor}>
                {isConnected
                  ? 'Server Connected'
                  : isOffline
                    ? 'Server Offline'
                    : 'Probing Server...'}
              </AppText>
              <AppText size={11.5} color={theme.colors.textSecondary}>
                {connectionDetail ||
                  (isConnected
                    ? 'Ready for chat, embeddings, and document search'
                    : 'Backend not responding at configured address')}
              </AppText>
            </View>
          </View>
        </View>

        {/* ── Actions ── */}
        <View style={styles.actionSection}>
          <Button
            title={discovering ? 'Auto-Detecting Server...' : 'Auto-Detect Server (Wi-Fi)'}
            onPress={autoDetect}
            loading={discovering}
            icon="radar"
            style={styles.actionBtn}
          />
          <Button
            title={isProbing ? 'Testing Latency...' : 'Ping Test Connection'}
            onPress={test}
            variant="outlined"
            loading={isProbing}
            icon="lan-connect"
            style={[styles.actionBtn, { marginTop: spacing.sm }]}
          />
          <Button
            title="Save Server URL"
            onPress={save}
            icon="content-save-outline"
            style={[styles.actionBtn, { marginTop: spacing.sm }]}
          />
        </View>
      </ScrollView>
    </Screen>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  contentScroll: {
    padding: spacing.lg,
    paddingBottom: spacing['4xl'],
    maxWidth: 640,
    width: '100%',
    alignSelf: 'center',
  },
  card: {
    borderRadius: radius.xl,
    borderWidth: 1,
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: spacing.md,
  },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inputContainer: {
    marginBottom: spacing.sm,
  },
  presetsBlock: {
    marginTop: spacing.xs,
  },
  presetsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs + 2,
  },
  presetChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  statusCard: {
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: spacing.md,
    marginBottom: spacing.lg,
  },
  statusCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  statusIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionSection: {
    width: '100%',
  },
  actionBtn: {
    width: '100%',
  },
});
