p = r'LocalMindMobile/src/screens/RegisterScreen.tsx'
with open(p, 'r', encoding='utf-8') as f:
    c = f.read()

c_norm = c.replace('\r\n', '\n')

target = """            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Configure server connection"
              onPress={() => navigation.navigate('ServerConnection')}
              style=[
                styles.serverBadge,
                {
                  backgroundColor: colors.surfaceVariant,
                  borderColor: colors.outlineVariant,
                },
              ]
              accessibilityRole="button"
              accessibilityLabel={`Server status: ${connectionStatus}`}>"""

replacement = """            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Server status: ${connectionStatus}`}
              onPress={() => navigation.navigate('ServerConnection')}
              style={[
                styles.serverBadge,
                {
                  backgroundColor: colors.surfaceVariant,
                  borderColor: colors.outlineVariant,
                },
              ]}>"""

if target in c_norm:
    c_norm = c_norm.replace(target, replacement, 1)
    with open(p, 'w', encoding='utf-8', newline='\r\n') as f:
        f.write(c_norm)
    print('Matched and successfully replaced target in RegisterScreen!')
else:
    print('Target still not found in normalized content!')
