/** Admin & Monitoring — server metrics, models, diagnostics, snapshots, vector optimize. */
import React from 'react';
import {Pressable, StyleSheet, View} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import {Screen} from '../components/Screen';
import {AppText} from '../components/AppText';
import {Card} from '../components/Card';
import {Button} from '../components/Button';
import {Badge} from '../components/Misc';
import {Icon} from '../components/Icon';
import {ErrorState, LoadingView} from '../components/States';
import * as UI from '../components/ui';
import {useSettingsStore} from '../store/settingsStore';
import {
  useModels,
  useDiagnostics,
  useSnapshots,
  useCreateSnapshot,
  usePullModel,
  useOptimizeVectorIndex,
} from '../hooks/useAdminData';
import {useTheme} from '../theme/useTheme';
import {spacing} from '../theme/spacing';
import type {ModelInfo, SnapshotInfo, SubsystemDiagnostic} from '../types/api-models';

function formatEngineTitle(name: string): string {
  const lower = (name || '').toLowerCase();
  if (lower.includes('qwen2.5')) {
    const tag = name.split(':')[1];
    return tag ? `Qwen 2.5 (${tag.toUpperCase()})` : 'Qwen 2.5 SLM';
  }
  if (lower.includes('llama')) {
    return name.replace(':', ' (') + (name.includes(':') ? ')' : '');
  }
  return name || 'LocalMind Neural Engine';
}

export const AdminScreen: React.FC = () => {
  const navigation = useNavigation();
  const theme = useTheme();
  const useNewDesign = useSettingsStore(s => s.useNewDesign);
  const {data: models} = useModels();
  const {
    data: diagnostics,
    isLoading: dLoading,
    isError: dError,
    error: dErrorObj,
    refetch: dRefetch,
  } = useDiagnostics();
  const {data: snapshots} = useSnapshots();
  const createSnapshot = useCreateSnapshot();
  const pullModel = usePullModel();
  const optimize = useOptimizeVectorIndex();

  const PressableComp: any = useNewDesign ? UI.PressableScale : Pressable;
  const CardComp: any = useNewDesign ? UI.Card : Card;
  const ButtonComp: any = useNewDesign ? UI.Button : Button;
  const BadgeComp: any = useNewDesign ? UI.Badge : Badge;

  if (dLoading) return <LoadingView />;
  if (dError) {
    const rawMsg = String((dErrorObj as any)?.message || '');
    const isAdminErr = rawMsg.includes('403') || rawMsg.toLowerCase().includes('admin access');
    const msg = isAdminErr
      ? 'Administrator privileges required to view server diagnostics.'
      : 'Could not connect to backend server. Please check connection in Settings.';

    return (
      <UI.ErrorBoundary name="AdminScreen">
        <Screen contentContainerStyle={styles.container}>
          <ErrorState
            message={msg}
            onRetry={() => {
              void dRefetch();
            }}
          />
        </Screen>
      </UI.ErrorBoundary>
    );
  }

  return (
    <UI.ErrorBoundary name="AdminScreen">
      <Screen scroll contentContainerStyle={styles.container}>
        <View style={styles.topHeaderBar}>
          <PressableComp
            onPress={() => navigation.goBack()}
            hitSlop={10}
            style={styles.backBtn}
            accessibilityRole="button"
            accessibilityLabel="Go back">
            <Icon name="arrow-left" size={20} color={theme.colors.textPrimary} />
          </PressableComp>
          <AppText variant="subtitle" weight="bold" color={theme.colors.textPrimary} style={{marginLeft: 12}}>
            Admin & Diagnostics
          </AppText>
        </View>

        <CardComp
          elevated
          bordered
          style={[styles.heroCard, useNewDesign && {borderColor: theme.colors.outlineVariant}]}>
          <View style={[styles.heroIcon, {backgroundColor: theme.colors.primaryContainer}]}>
            <Icon name="server-network" size={32} color={theme.colors.primary} />
          </View>
          <AppText variant="title" weight="bold" align="center">
            Admin & Server Health
          </AppText>
          <AppText size={13} color={theme.colors.textSecondary} align="center">
            Monitor local inference engines, vector index performance, and latency metrics.
          </AppText>
        </CardComp>

        <AppText variant="label" weight="bold" color={theme.colors.textSecondary} style={styles.section}>
          SYSTEM DIAGNOSTICS
        </AppText>
        {diagnostics ? (
          <CardComp
            elevated
            bordered
            padding
            style={[styles.card, useNewDesign && {borderColor: theme.colors.outlineVariant}]}>
            <View style={styles.metricRow}>
              <AppText weight="bold" style={styles.flex}>
                Overall Server Status
              </AppText>
              <BadgeComp
                label={diagnostics.overall_status.toUpperCase()}
                tone={diagnostics.overall_status === 'healthy' ? 'success' : 'warning'}
              />
            </View>
            {diagnostics.subsystems?.map((s: SubsystemDiagnostic, i: number) => (
              <View key={i} style={styles.metricRow}>
                <AppText size={13} style={styles.flex}>
                  {s.name}{' '}
                  <AppText size={11} color={theme.colors.textTertiary}>
                    ({Math.round(s.latency_ms)}ms)
                  </AppText>
                </AppText>
                <BadgeComp
                  label={s.status.toUpperCase()}
                  tone={
                    s.status === 'healthy'
                      ? 'success'
                      : s.status === 'degraded'
                        ? 'warning'
                        : 'error'
                  }
                />
              </View>
            ))}
          </CardComp>
        ) : null}

        <AppText variant="label" weight="bold" color={theme.colors.textSecondary} style={styles.section}>
          INSTALLED NEURAL ENGINES
        </AppText>
        <CardComp
          elevated
          bordered
          padding
          style={[styles.card, useNewDesign && {borderColor: theme.colors.outlineVariant}]}>
          {models?.installed_models?.length ? (
            models.installed_models.map((m: ModelInfo, i: number) => (
              <View key={i} style={styles.metricRow}>
                <View style={styles.flex}>
                  <AppText weight="bold" size={14}>
                    {formatEngineTitle(m.name)}
                  </AppText>
                  <AppText size={11} color={theme.colors.textTertiary}>
                    {m.parameter_size} • {m.quantization_level} • {m.size_gb}GB
                  </AppText>
                </View>
                <View style={styles.engineActions}>
                  <BadgeComp label="INSTALLED" tone="success" />
                  <ButtonComp
                    title="Update"
                    variant="tonal"
                    size="sm"
                    fullWidth={false}
                    onPress={() => void pullModel.mutateAsync(m.name)}
                    loading={pullModel.isPending}
                  />
                </View>
              </View>
            ))
          ) : (
            <AppText color={theme.colors.textSecondary} size={13}>
              No models installed yet.
            </AppText>
          )}
        </CardComp>

        <AppText variant="label" weight="bold" color={theme.colors.textSecondary} style={styles.section}>
          SYSTEM SNAPSHOTS
        </AppText>
        <CardComp
          elevated
          bordered
          padding
          style={[styles.card, useNewDesign && {borderColor: theme.colors.outlineVariant}]}>
          <ButtonComp
            title="Create Snapshot"
            variant="tonal"
            onPress={() => void createSnapshot.mutateAsync()}
            loading={createSnapshot.isPending}
          />
          {snapshots?.length ? (
            snapshots.slice(0, 3).map((s: SnapshotInfo, i: number) => (
              <AppText key={i} size={12} color={theme.colors.textSecondary} style={{marginTop: 8}}>
                • {s.snapshot_id} ({s.total_documents} docs, {s.vector_chunks} chunks)
              </AppText>
            ))
          ) : (
            <AppText size={12} color={theme.colors.textTertiary} style={{marginTop: 8}}>
              No snapshots created yet.
            </AppText>
          )}
        </CardComp>

        <View style={{marginTop: spacing.xl}}>
          <ButtonComp
            title="Optimize Vector Index (FAISS/Chroma)"
            variant="outlined"
            onPress={() => void optimize.mutateAsync()}
            loading={optimize.isPending}
          />
        </View>
      </Screen>
    </UI.ErrorBoundary>
  );
};

const styles = StyleSheet.create({
  topHeaderBar: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(150,150,150,0.2)',
  },
  container: {padding: spacing.lg, paddingBottom: spacing['3xl'], width: '100%', maxWidth: 800, alignSelf: 'center'},
  heroCard: {alignItems: 'center', padding: spacing.xl, gap: spacing.xs},
  heroIcon: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  section: {marginTop: spacing.xl, marginBottom: spacing.sm},
  card: {marginBottom: spacing.sm},
  metricRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 0.5,
    borderBottomColor: 'rgba(150,150,150,0.15)',
  },
  engineActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginLeft: 8,
  },
  flex: {flex: 1},
});
