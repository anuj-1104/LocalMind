import os

def patch_login():
    p = r"LocalMindMobile/src/screens/LoginScreen.tsx"
    with open(p, "r", encoding="utf-8") as f:
        c = f.read()
    c = c.replace(
        "                  <Pressable\n                    onPress={() => navigation.navigate('ServerConnection')}\n                    style={styles.changeServerLink}>",
        "                  <Pressable\n                    accessibilityRole=\"button\"\n                    accessibilityLabel=\"Configure server IP connection\"\n                    onPress={() => navigation.navigate('ServerConnection')}\n                    style={styles.changeServerLink}>"
    )
    with open(p, "w", encoding="utf-8", newline="\r\n") as f:
        f.write(c)
    print("LoginScreen patched!")

def patch_register():
    p = r"LocalMindMobile/src/screens/RegisterScreen.tsx"
    with open(p, "r", encoding="utf-8") as f:
        c = f.read()
    c = c.replace(
        "            <Pressable\n              onPress={() => navigation.navigate('ServerConnection')}\n              style={[",
        "            <Pressable\n              accessibilityRole=\"button\"\n              accessibilityLabel=\"Configure server connection\"\n              onPress={() => navigation.navigate('ServerConnection')}\n              style=["
    )
    c = c.replace(
        "                  <Pressable\n                    onPress={() => navigation.navigate('ServerConnection')}\n                    style={styles.changeServerLink}>",
        "                  <Pressable\n                    accessibilityRole=\"button\"\n                    accessibilityLabel=\"Configure server IP connection\"\n                    onPress={() => navigation.navigate('ServerConnection')}\n                    style={styles.changeServerLink}>"
    )
    with open(p, "w", encoding="utf-8", newline="\r\n") as f:
        f.write(c)
    print("RegisterScreen patched!")

def patch_document_detail():
    p = r"LocalMindMobile/src/screens/DocumentDetailScreen.tsx"
    with open(p, "r", encoding="utf-8") as f:
        c = f.read()
    # Fix contrast on flashcards button
    c = c.replace(
        "{backgroundColor: isDark ? 'rgba(245, 158, 11, 0.15)' : '#FEF3C7', borderColor: '#F59E0B44', borderWidth: 1}",
        "{backgroundColor: isDark ? 'rgba(245, 158, 11, 0.15)' : '#FEF3C7', borderColor: theme.colors.outlineVariant, borderWidth: 1}"
    )
    c = c.replace(
        "<AppText size={13} weight=\"bold\" color=\"#F59E0B\" style={{marginTop: 6}}>",
        "<AppText size={13} weight=\"bold\" color={isDark ? '#FBBF24' : '#78350F'} style={{marginTop: 6}}>"
    )
    # Fix summary card colors
    c = c.replace(
        "{backgroundColor: isDark ? '#151C2C' : '#F0F9FF', borderColor: isDark ? '#1E3A8A' : '#BAE6FD'}",
        "{backgroundColor: theme.colors.surfaceElevated, borderColor: theme.colors.outlineVariant}"
    )
    with open(p, "w", encoding="utf-8", newline="\r\n") as f:
        f.write(c)
    print("DocumentDetailScreen patched!")

def patch_document_viewer():
    p = r"LocalMindMobile/src/screens/DocumentViewerScreen.tsx"
    with open(p, "r", encoding="utf-8") as f:
        c = f.read()
    c = c.replace(
        "backgroundColor: theme.dark ? '#1A1E2E' : theme.colors.surface,\n              borderColor: theme.dark ? '#4F46E5' : '#C7D2FE',",
        "backgroundColor: theme.colors.surfaceElevated,\n              borderColor: theme.colors.primary,"
    )
    with open(p, "w", encoding="utf-8", newline="\r\n") as f:
        f.write(c)
    print("DocumentViewerScreen patched!")

if __name__ == "__main__":
    patch_login()
    patch_register()
    patch_document_detail()
    patch_document_viewer()

