path = r"D:\Project_MCA_SEM3\LocalMindMobile\src\components\chat\AssistantMessage.tsx"
with open(path, "r", encoding="utf-8") as f:
    text = f.read()

# Replace the header content
old_block_part = """        {/* Modern LocalMind Header */}
        <View style={styles.headerRow}>
          <View style={styles.headerLeft}>
            <View
              style={[
                styles.avatarCircle,
                {
                  backgroundColor: theme.dark ? 'rgba(133, 133, 255, 0.16)' : '#EEF2FF',
                },
              ]}>
              <Icon name="creation" size={13} color={theme.colors.primary} />
            </View>
            <AppText size={12} weight="bold" color={theme.colors.textPrimary}>
              LocalMind
            </AppText>
            <View
              style={[
                styles.modelPill,
                {
                  backgroundColor: theme.dark ? 'rgba(255, 255, 255, 0.06)' : '#F1F5F9',
                  borderColor: theme.dark ? 'rgba(255, 255, 255, 0.08)' : '#E2E8F0',
                },
              ]}>
              <AppText size={9.5} weight="medium" color={theme.colors.textTertiary}>
                Sovereign 3.2
              </AppText>
            </View>

            {hasDocSources ? ("""

new_block_part = """        {/* Header Row: Grounding badge & timestamp */}
        {(hasDocSources || !message.isWelcome) ? (
          <View style={styles.headerRow}>
            <View style={styles.headerLeft}>
              {hasDocSources ? ("""

if old_block_part in text:
    text = text.replace(old_block_part, new_block_part)
    print("Direct replacement succeeded!")
elif old_block_part.replace("\n", "\r\n") in text:
    text = text.replace(old_block_part.replace("\n", "\r\n"), new_block_part.replace("\n", "\r\n"))
    print("CRLF replacement succeeded!")
else:
    print("old_block_part not found, trying partial search...")
    idx = text.find("{/* Modern LocalMind Header */}")
    print("Index of comment:", idx)

# Check closing tag for headerRow
old_close = """          {!message.isWelcome && (
            <AppText variant="caption" size={10.5} color={theme.colors.textTertiary}>
              {formatRelativeTime(message.timestamp)}
            </AppText>
          )}
        </View>"""

new_close = """          {!message.isWelcome && (
            <AppText variant="caption" size={10.5} color={theme.colors.textTertiary}>
              {formatRelativeTime(message.timestamp)}
            </AppText>
          )}
        </View>
        ) : null}"""

if old_close in text:
    text = text.replace(old_close, new_close)
    print("Direct close replacement succeeded!")
elif old_close.replace("\n", "\r\n") in text:
    text = text.replace(old_close.replace("\n", "\r\n"), new_close.replace("\n", "\r\n"))
    print("CRLF close replacement succeeded!")

with open(path, "w", encoding="utf-8") as f:
    f.write(text)

print("AssistantMessage.tsx updated successfully!")
