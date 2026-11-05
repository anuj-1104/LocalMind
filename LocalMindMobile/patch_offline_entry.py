import re

# 1. Update WelcomeScreen.tsx
with open(r'LocalMindMobile/src/screens/WelcomeScreen.tsx', 'r', encoding='utf-8') as f:
    w = f.read()

if "enterOfflineMode" not in w:
    # Add enterOfflineMode function
    w = w.replace(
        "  const isCompact = windowHeight < 720 || windowWidth < 360;",
        """  const isCompact = windowHeight < 720 || windowWidth < 360;

  const enterOfflineMode = async () => {
    const { hapticFeedback } = await import('../services/hapticService');
    const { useAuthStore } = await import('../store/authStore');
    hapticFeedback.mediumClick();
    await useAuthStore.getState().setSession({
      access_token: 'offline_session_token',
      refresh_token: 'offline_refresh_token',
      user: {
        id: 'offline_user_1',
        email: 'offline@localmind.ai',
        name: 'Sovereign User',
        role: 'user',
        is_active: true,
        created_at: new Date().toISOString(),
      },
    });
  };"""
    )

    # Add the offline link below serverChip
    target_chip_end = """              <Icon
                name="chevron-right"
                size={14}
                color={theme.colors.textTertiary}
                style={{ marginLeft: 3 }}
              />
            </PressableScale>"""

    new_chip_end = """              <Icon
                name="chevron-right"
                size={14}
                color={theme.colors.textTertiary}
                style={{ marginLeft: 3 }}
              />
            </PressableScale>

            {/* Offline Sovereign Mode Entry */}
            <Pressable
              onPress={enterOfflineMode}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Explore in offline sovereign mode"
              style={{ marginTop: 10, alignItems: 'center' }}>
              <AppText size={12} color={theme.colors.textTertiary}>
                Or explore in{' '}
                <AppText size={12} weight="bold" color={theme.colors.primary}>
                  Offline Sovereign Mode ›
                </AppText>
              </AppText>
            </Pressable>"""

    w = w.replace(target_chip_end, new_chip_end)

with open(r'LocalMindMobile/src/screens/WelcomeScreen.tsx', 'w', encoding='utf-8') as f:
    f.write(w)

print("WelcomeScreen offline mode added.")

# 2. Update LoginScreen.tsx
with open(r'LocalMindMobile/src/screens/LoginScreen.tsx', 'r', encoding='utf-8') as f:
    login = f.read()

if "enterOfflineMode" not in login:
    login = login.replace(
        "  const submit = async () => {",
        """  const enterOfflineMode = async () => {
    hapticFeedback.mediumClick();
    await setSession({
      access_token: 'offline_session_token',
      refresh_token: 'offline_refresh_token',
      user: {
        id: 'offline_user_1',
        email: email.trim() || 'offline@localmind.ai',
        name: 'Sovereign User',
        role: 'user',
        is_active: true,
        created_at: new Date().toISOString(),
      },
    });
  };

  const submit = async () => {"""
    )

    err_link_target = """                    <AppText size={12} weight="bold" color={colors.primary}>
                      Configure Server IP ({displayHost})
                    </AppText>
                  </Pressable>"""

    err_link_new = """                    <AppText size={12} weight="bold" color={colors.primary}>
                      Configure Server IP ({displayHost})
                    </AppText>
                  </Pressable>

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Continue in offline sovereign mode"
                    onPress={enterOfflineMode}
                    style={[styles.changeServerLink, { marginTop: 6 }]}>
                    <Icon
                      name="shield-check"
                      size={13}
                      color={colors.secondary}
                      style={{ marginRight: 4 }}
                    />
                    <AppText size={12} weight="bold" color={colors.secondary}>
                      Continue in Offline Sovereign Mode →
                    </AppText>
                  </Pressable>"""

    login = login.replace(err_link_target, err_link_new)

with open(r'LocalMindMobile/src/screens/LoginScreen.tsx', 'w', encoding='utf-8') as f:
    f.write(login)

print("LoginScreen offline mode added.")

