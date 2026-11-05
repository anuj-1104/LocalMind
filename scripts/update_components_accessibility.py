import os

def update_drawer():
    p = r"LocalMindMobile/src/components/CustomDrawerContent.tsx"
    with open(p, "r", encoding="utf-8") as f:
        c = f.read()

    # Add accessibilityRole and accessibilityLabel to drawer row
    c = c.replace(
        "    <Pressable\n      key={item.id}\n      onPress={() => {",
        "    <Pressable\n      key={item.id}\n      accessibilityRole=\"button\"\n      accessibilityLabel={item.label}\n      accessibilityHint={item.subtitle}\n      onPress={() => {"
    )

    # Add accessibility to close drawer button
    c = c.replace(
        "          <Pressable\n            onPress={() => props.navigation.closeDrawer()}\n            hitSlop={10}",
        "          <Pressable\n            accessibilityRole=\"button\"\n            accessibilityLabel=\"Close navigation drawer\"\n            onPress={() => props.navigation.closeDrawer()}\n            hitSlop={10}"
    )

    # Add accessibility to userCard
    c = c.replace(
        "        <Pressable\n          style={styles.userCard}\n          onPress={() => navigateTo('Profile')}>",
        "        <Pressable\n          accessibilityRole=\"button\"\n          accessibilityLabel={`User profile: ${name}`}\n          style={styles.userCard}\n          onPress={() => navigateTo('Profile')}>"
    )

    # Add accessibility to telemetryPill
    c = c.replace(
        "        <Pressable\n          onPress={() => navigateTo('ServerConnection')}\n          style={[",
        "        <Pressable\n          accessibilityRole=\"button\"\n          accessibilityLabel={`Connection status: ${isConnected ? 'Localmind Ready' : 'Air-Gapped Offline'}`}\n          onPress={() => navigateTo('ServerConnection')}\n          style=["
    )

    # Replace hardcoded dark colors in drawer with theme tokens
    c = c.replace("backgroundColor: isDark ? '#121215' : '#EEF2FF'", "backgroundColor: isDark ? theme.colors.surface : theme.colors.surfaceVariant")
    c = c.replace("backgroundColor: isDark ? '#18181B' : '#FFFFFF'", "backgroundColor: isDark ? theme.colors.surfaceElevated : '#FFFFFF'")
    c = c.replace("backgroundColor: isDark ? '#0F0F12' : '#F8FAFC'", "backgroundColor: isDark ? theme.colors.surface : '#F8FAFC'")

    with open(p, "w", encoding="utf-8", newline="\r\n") as f:
        f.write(c)
    print("CustomDrawerContent updated!")

def update_action_sheet():
    p = r"LocalMindMobile/src/components/ActionSheet.tsx"
    with open(p, "r", encoding="utf-8") as f:
        c = f.read()
    c = c.replace(
        "        <Pressable\n          style={styles.backdrop}\n          onPress={onClose}\n          accessibilityLabel=\"Close menu\"\n        />",
        "        <Pressable\n          accessibilityRole=\"button\"\n          accessibilityLabel=\"Close menu\"\n          style={styles.backdrop}\n          onPress={onClose}\n        />"
    )
    with open(p, "w", encoding="utf-8", newline="\r\n") as f:
        f.write(c)
    print("ActionSheet updated!")

def update_confirm_dialog():
    p = r"LocalMindMobile/src/components/ConfirmDialog.tsx"
    with open(p, "r", encoding="utf-8") as f:
        c = f.read()
    c = c.replace(
        "      <Pressable style={styles.backdrop} onPress={onCancel}>",
        "      <Pressable accessibilityRole=\"button\" accessibilityLabel=\"Dismiss dialog\" style={styles.backdrop} onPress={onCancel}>"
    )
    with open(p, "w", encoding="utf-8", newline="\r\n") as f:
        f.write(c)
    print("ConfirmDialog updated!")

def update_offline_banner():
    p = r"LocalMindMobile/src/components/OfflineBanner.tsx"
    with open(p, "r", encoding="utf-8") as f:
        c = f.read()
    c = c.replace("backgroundColor: theme.dark ? '#3B1D28' : '#FFF4E0'", "backgroundColor: theme.colors.warningContainer")
    c = c.replace("borderBottomColor: theme.dark ? '#78350F' : '#FBBF24'", "borderBottomColor: theme.colors.outlineVariant")
    c = c.replace("color={theme.dark ? '#FDE68A' : '#92400E'}", "color={theme.colors.onWarning}")
    with open(p, "w", encoding="utf-8", newline="\r\n") as f:
        f.write(c)
    print("OfflineBanner updated!")

if __name__ == "__main__":
    update_drawer()
    update_action_sheet()
    update_confirm_dialog()
    update_offline_banner()

