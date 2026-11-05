import os

home_path = r"D:\Project_MCA_SEM3\LocalMindMobile\src\screens\HomeScreen.tsx"
with open(home_path, "r", encoding="utf-8") as f:
    text = f.read()

start_target = "{/* Modern Bento KPI Grid */}"
end_target = "{/* Sovereign AI Studio Spotlight Feature Card */}"

start_idx = text.find(start_target)
end_idx = text.find(end_target)

if start_idx != -1 and end_idx != -1:
    new_grid = """{/* Modern Bento KPI Grid */}
        <View style={styles.metricsGrid}>
          <View style={styles.metricsRow}>
            <PressableScale
              onPress={() => nav.navigate('Files' as never)}
              style={[
                styles.metricBentoCard,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.dark ? 'rgba(255, 255, 255, 0.08)' : theme.colors.outlineVariant,
                },
              ]}>
              <View style={styles.metricTopRow}>
                <View style={[styles.metricIconBox, { backgroundColor: isDark ? 'rgba(133, 133, 255, 0.16)' : '#EEF2FF' }]}>
                  <Icon name="file-document-outline" size={16} color={theme.colors.primary} />
                </View>
                <AppText size={18} weight="bold" color={theme.colors.textPrimary}>
                  {totalSourcesCount}
                </AppText>
              </View>
              <AppText size={11.5} weight="semibold" color={theme.colors.textSecondary} style={{ marginTop: 6 }} numberOfLines={1}>
                {totalSourcesCount === 1 ? 'Source' : 'Sources'}
              </AppText>
            </PressableScale>

            <PressableScale
              onPress={() => nav.navigate('Workspaces' as never)}
              style={[
                styles.metricBentoCard,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.dark ? 'rgba(255, 255, 255, 0.08)' : theme.colors.outlineVariant,
                },
              ]}>
              <View style={styles.metricTopRow}>
                <View style={[styles.metricIconBox, { backgroundColor: isDark ? 'rgba(167, 139, 250, 0.16)' : '#F5F3FF' }]}>
                  <Icon name="folder-multiple-outline" size={16} color={theme.colors.secondary} />
                </View>
                <AppText size={18} weight="bold" color={theme.colors.textPrimary}>
                  {workspacesCount}
                </AppText>
              </View>
              <AppText size={11.5} weight="semibold" color={theme.colors.textSecondary} style={{ marginTop: 6 }} numberOfLines={1}>
                {workspacesCount === 1 ? 'Notebook' : 'Notebooks'}
              </AppText>
            </PressableScale>
          </View>

          <View style={styles.metricsRow}>
            <PressableScale
              onPress={() => appNav.openChats()}
              style={[
                styles.metricBentoCard,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.dark ? 'rgba(255, 255, 255, 0.08)' : theme.colors.outlineVariant,
                },
              ]}>
              <View style={styles.metricTopRow}>
                <View style={[styles.metricIconBox, { backgroundColor: isDark ? 'rgba(251, 191, 36, 0.16)' : '#FFFBEB' }]}>
                  <Icon name="history" size={16} color="#FBBF24" />
                </View>
                <AppText size={18} weight="bold" color={theme.colors.textPrimary}>
                  {chatsCount}
                </AppText>
              </View>
              <AppText size={11.5} weight="semibold" color={theme.colors.textSecondary} style={{ marginTop: 6 }} numberOfLines={1}>
                {chatsCount === 1 ? 'AI Chat' : 'AI Chats'}
              </AppText>
            </PressableScale>

            <PressableScale
              onPress={() => appNav.openVoiceNotes()}
              style={[
                styles.metricBentoCard,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.dark ? 'rgba(255, 255, 255, 0.08)' : theme.colors.outlineVariant,
                },
              ]}>
              <View style={styles.metricTopRow}>
                <View style={[styles.metricIconBox, { backgroundColor: isDark ? 'rgba(52, 211, 153, 0.16)' : '#ECFDF5' }]}>
                  <Icon name="microphone-outline" size={16} color="#34D399" />
                </View>
                <View style={[styles.airgapPill, { backgroundColor: isDark ? 'rgba(52, 211, 153, 0.15)' : '#D1FAE5' }]}>
                  <AppText size={9.5} weight="bold" color="#10B981">
                    OFFLINE
                  </AppText>
                </View>
              </View>
              <AppText size={11.5} weight="semibold" color={theme.colors.textSecondary} style={{ marginTop: 6 }} numberOfLines={1}>
                Voice Notes
              </AppText>
            </PressableScale>
          </View>
        </View>

        """
    text = text[:start_idx] + new_grid + text[end_idx:]
    print("Replaced metricsGrid with 2 rows cleanly.")

# Update styles in HomeScreen.tsx
old_styles = """  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: spacing.sm,
    width: '100%',
  },
  metricBentoCard: {
    width: '48.8%',
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
  },"""

new_styles = """  metricsGrid: {
    gap: 8,
    marginTop: spacing.sm,
    width: '100%',
  },
  metricsRow: {
    flexDirection: 'row',
    gap: 8,
    width: '100%',
  },
  metricBentoCard: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 1,
  },"""

if old_styles in text:
    text = text.replace(old_styles, new_styles)
elif old_styles.replace("\n", "\r\n") in text:
    text = text.replace(old_styles.replace("\n", "\r\n"), new_styles.replace("\n", "\r\n"))
print("HomeScreen styles updated.")

with open(home_path, "w", encoding="utf-8") as f:
    f.write(text)

print("Finished refinement!")
