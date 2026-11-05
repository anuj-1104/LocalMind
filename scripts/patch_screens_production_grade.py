import os
import re

def patch_chat_screen():
    p = r"LocalMindMobile/src/screens/ChatScreen.tsx"
    with open(p, "r", encoding="utf-8") as f:
        c = f.read()

    # Back button
    c = c.replace(
        "            <Pressable\n              onPress={() => navigation.goBack()}\n              hitSlop={8}",
        "            <Pressable\n              accessibilityRole=\"button\"\n              accessibilityLabel=\"Go back\"\n              onPress={() => navigation.goBack()}\n              hitSlop={8}"
    )

    # Drawer toggle
    c = c.replace(
        "            <Pressable\n              onPress={() => {\n                const parent = navigation.getParent();\n                if (parent && 'openDrawer' in parent) {\n                  (parent as any).openDrawer();\n                }\n              }}\n              hitSlop={8}",
        "            <Pressable\n              accessibilityRole=\"button\"\n              accessibilityLabel=\"Open navigation drawer\"\n              onPress={() => {\n                const parent = navigation.getParent();\n                if (parent && 'openDrawer' in parent) {\n                  (parent as any).openDrawer();\n                }\n              }}\n              hitSlop={8}"
    )

    # History button
    c = c.replace(
        "          <Pressable\n            onPress={() => navigation.navigate('Chats')}\n            hitSlop={8}",
        "          <Pressable\n            accessibilityRole=\"button\"\n            accessibilityLabel=\"Open chat history\"\n            onPress={() => navigation.navigate('Chats')}\n            hitSlop={8}"
    )

    # Read aloud button
    c = c.replace(
        "          <Pressable\n            onPress={() => {\n              const lastAssistantMsg =",
        "          <Pressable\n            accessibilityRole=\"button\"\n            accessibilityLabel=\"Read last response aloud\"\n            onPress={() => {\n              const lastAssistantMsg ="
    )

    # New chat button
    c = c.replace(
        "          <Pressable\n            onPress={() => startNewChat()}\n            hitSlop={10}",
        "          <Pressable\n            accessibilityRole=\"button\"\n            accessibilityLabel=\"Start new chat conversation\"\n            onPress={() => startNewChat()}\n            hitSlop={10}"
    )

    # Scroll to bottom FAB
    c = c.replace(
        "                <PressableScale\n                  onPress={() => scrollToBottom(true)}\n                  style={[",
        "                <PressableScale\n                  accessibilityRole=\"button\"\n                  accessibilityLabel=\"Scroll to newest message\"\n                  onPress={() => scrollToBottom(true)}\n                  style=["
    )

    with open(p, "w", encoding="utf-8", newline="\r\n") as f:
        f.write(c)
    print("ChatScreen patched!")

def patch_workspace_chat_screen():
    p = r"LocalMindMobile/src/screens/WorkspaceChatScreen.tsx"
    with open(p, "r", encoding="utf-8") as f:
        c = f.read()

    # Back button
    c = c.replace(
        "            <Pressable\n              onPress={() => navigation.goBack()}\n              hitSlop={8}",
        "            <Pressable\n              accessibilityRole=\"button\"\n              accessibilityLabel=\"Go back\"\n              onPress={() => navigation.goBack()}\n              hitSlop={8}"
    )

    # Audio assistant button
    c = c.replace(
        "          <Pressable\n            onPress={() => setIsVoiceAssistantOpen(true)}\n            style={[styles.audioOrbBtn",
        "          <Pressable\n            accessibilityRole=\"button\"\n            accessibilityLabel=\"Open full-screen AI voice assistant\"\n            onPress={() => setIsVoiceAssistantOpen(true)}\n            style={[styles.audioOrbBtn"
    )

    # Stop generation button
    c = c.replace(
        "            <Pressable\n              onPress={stop}\n              hitSlop={8}\n              style={[styles.iconButton",
        "            <Pressable\n              accessibilityRole=\"button\"\n              accessibilityLabel=\"Stop AI response generation\"\n              onPress={stop}\n              hitSlop={8}\n              style={[styles.iconButton"
    )

    # Send button
    c = c.replace(
        "            <Pressable\n              onPress={() => void send()}\n              hitSlop={8}\n              disabled={!input.trim()",
        "            <Pressable\n              accessibilityRole=\"button\"\n              accessibilityLabel=\"Send message\"\n              onPress={() => void send()}\n              hitSlop={8}\n              disabled={!input.trim()"
    )

    with open(p, "w", encoding="utf-8", newline="\r\n") as f:
        f.write(c)
    print("WorkspaceChatScreen patched!")

def patch_files_screen():
    p = r"LocalMindMobile/src/screens/FilesScreen.tsx"
    with open(p, "r", encoding="utf-8") as f:
        c = f.read()

    # Drawer button
    c = c.replace(
        "          <Pressable\n            onPress={() => appNav.openDrawer()}\n            hitSlop={8}",
        "          <Pressable\n            accessibilityRole=\"button\"\n            accessibilityLabel=\"Open navigation drawer\"\n            onPress={() => appNav.openDrawer()}\n            hitSlop={8}"
    )

    # Filter chips
    c = c.replace(
        "          <Pressable\n            onPress={() => setActiveFilter('ALL')}",
        "          <Pressable\n            accessibilityRole=\"button\"\n            accessibilityLabel=\"Filter by all file formats\"\n            onPress={() => setActiveFilter('ALL')}"
    )
    c = c.replace(
        "          <Pressable\n            onPress={() => setActiveFilter('PDF')}",
        "          <Pressable\n            accessibilityRole=\"button\"\n            accessibilityLabel=\"Filter by PDF documents\"\n            onPress={() => setActiveFilter('PDF')}"
    )
    c = c.replace(
        "          <Pressable\n            onPress={() => setActiveFilter('DOCX')}",
        "          <Pressable\n            accessibilityRole=\"button\"\n            accessibilityLabel=\"Filter by Word documents\"\n            onPress={() => setActiveFilter('DOCX')}"
    )
    c = c.replace(
        "          <Pressable\n            onPress={() => setActiveFilter('TXT')}",
        "          <Pressable\n            accessibilityRole=\"button\"\n            accessibilityLabel=\"Filter by plain text files\"\n            onPress={() => setActiveFilter('TXT')}"
    )

    with open(p, "w", encoding="utf-8", newline="\r\n") as f:
        f.write(c)
    print("FilesScreen patched!")

def patch_workspaces_screen():
    p = r"LocalMindMobile/src/screens/WorkspacesScreen.tsx"
    with open(p, "r", encoding="utf-8") as f:
        c = f.read()

    # Drawer button
    c = c.replace(
        "        <Pressable\n          onPress={() => appNav.openDrawer()}\n          hitSlop={8}",
        "        <Pressable\n          accessibilityRole=\"button\"\n          accessibilityLabel=\"Open navigation drawer\"\n          onPress={() => appNav.openDrawer()}\n          hitSlop={8}"
    )

    with open(p, "w", encoding="utf-8", newline="\r\n") as f:
        f.write(c)
    print("WorkspacesScreen patched!")

def patch_profile_screen():
    p = r"LocalMindMobile/src/screens/ProfileScreen.tsx"
    with open(p, "r", encoding="utf-8") as f:
        c = f.read()

    # Back button
    c = c.replace(
        "        <Pressable\n          onPress={() => {\n            if (nav.canGoBack()) {",
        "        <Pressable\n          accessibilityRole=\"button\"\n          accessibilityLabel=\"Go back\"\n          onPress={() => {\n            if (nav.canGoBack()) {"
    )

    # Edit profile button
    c = c.replace(
        "              <Pressable\n                onPress={openEditModal}\n                hitSlop={8}",
        "              <Pressable\n                accessibilityRole=\"button\"\n                accessibilityLabel=\"Edit user name and avatar\"\n                onPress={openEditModal}\n                hitSlop={8}"
    )

    # Theme toggle quick button
    c = c.replace(
        "        <Pressable\n          onPress={() => {\n            const nextPref = theme.dark ?",
        "        <Pressable\n          accessibilityRole=\"button\"\n          accessibilityLabel=\"Toggle theme mode\"\n          onPress={() => {\n            const nextPref = theme.dark ?"
    )

    with open(p, "w", encoding="utf-8", newline="\r\n") as f:
        f.write(c)
    print("ProfileScreen patched!")

def patch_slides_screen():
    p = r"LocalMindMobile/src/screens/SlidesScreen.tsx"
    with open(p, "r", encoding="utf-8") as f:
        c = f.read()

    # Back button
    c = c.replace(
        "        <Pressable onPress={() => nav.goBack()} hitSlop={8} style={styles.iconButton}>",
        "        <Pressable accessibilityRole=\"button\" accessibilityLabel=\"Go back\" onPress={() => nav.goBack()} hitSlop={8} style={styles.iconButton}>"
    )

    # TTS audio toggle
    c = c.replace(
        "        <Pressable\n            onPress={handleToggleSpeak}\n            style={[",
        "        <Pressable\n            accessibilityRole=\"button\"\n            accessibilityLabel=\"Read slide presentation aloud\"\n            onPress={handleToggleSpeak}\n            style=["
    )

    # Share slides
    c = c.replace(
        "        <Pressable onPress={handleShare} style={styles.iconButton} hitSlop={8}>",
        "        <Pressable accessibilityRole=\"button\" accessibilityLabel=\"Share slide presentation\" onPress={handleShare} style={styles.iconButton} hitSlop={8}>"
    )

    # New deck
    c = c.replace(
        "        <Pressable onPress={() => setShowNewDeckModal(true)} style={styles.iconButton} hitSlop={8}>",
        "        <Pressable accessibilityRole=\"button\" accessibilityLabel=\"Generate new slide deck\" onPress={() => setShowNewDeckModal(true)} style={styles.iconButton} hitSlop={8}>"
    )

    with open(p, "w", encoding="utf-8", newline="\r\n") as f:
        f.write(c)
    print("SlidesScreen patched!")

if __name__ == "__main__":
    patch_chat_screen()
    patch_workspace_chat_screen()
    patch_files_screen()
    patch_workspaces_screen()
    patch_profile_screen()
    patch_slides_screen()

